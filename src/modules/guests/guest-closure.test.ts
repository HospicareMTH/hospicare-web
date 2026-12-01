// @vitest-environment node

import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import { signInAsSuperUser } from "@/testing/action-session";
import { closeGuestWithEpicrisis } from "@/testing/epicrisis-closure";

import { annulGuestAction, updateGuestAction } from "./actions";
import {
  buildEmptyGuest,
  DEFAULT_GUEST_SORT,
  type GuestDetailsInput,
  guestDetailsSchema,
} from "./schemas";
import {
  acceptAdmissionInterview,
  createGuestManually,
  findGuest,
  findGuestLockMessage,
  findGuestSummary,
  findGuestToEdit,
  GUEST_REJECTION_MESSAGES,
  listInterviewIdsWithClosedGuest,
  searchGuests,
} from "./service";
import { guests } from "./tables";
import { insertFictitiousInterviewId } from "./test-fixtures";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const VALID_REASON = "Carga duplicada por error";

function buildInput(): GuestDetailsInput {
  return {
    ...buildEmptyGuest("2026-11-20"),
    firstName: "Persona",
    lastName: "Ficticia",
    birthDate: "1950-01-01",
    dni: "11.222.333",
    address: "Calle Ficticia 123",
  };
}

async function createGuest(actorUserId: string): Promise<string> {
  const result = await createGuestManually(
    actorUserId,
    guestDetailsSchema.parse(buildInput()),
  );
  if (result.status !== "success") {
    throw new Error("No se creó el huésped de prueba.");
  }
  return result.guestId;
}

async function loadForEdit(guestId: string) {
  const guest = await findGuestToEdit(guestId);
  if (!guest) {
    throw new Error("No se encontró el huésped de prueba.");
  }
  return guest;
}

async function countAuditEntries(guestId: string): Promise<number> {
  const result = await getDatabase().execute<{ total: number }>(
    sql`select count(*)::integer as total from audit_log
        where resource = 'guest' and resource_id = ${guestId}`,
  );
  return result.rows[0]?.total ?? 0;
}

describe("huéspedes: registro cerrado por una epicrisis activa", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("CA-14, RN-05, RF-HUE-05: no se edita, aunque el servidor reciba el pedido", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await createGuest(actorUserId);
    await closeGuestWithEpicrisis(guestId);
    const { version } = await loadForEdit(guestId);
    const auditEntriesBefore = await countAuditEntries(guestId);

    await expect(
      updateGuestAction(guestId, version, {
        ...buildInput(),
        address: "Otra Calle Ficticia 456",
      }),
    ).resolves.toEqual({
      status: "rejected",
      message: GUEST_REJECTION_MESSAGES.closedByEpicrisis,
    });

    const [guest] = await getDatabase()
      .select({ address: guests.address })
      .from(guests)
      .where(eq(guests.id, guestId));
    expect(guest?.address).toBe("Calle Ficticia 123");
    await expect(countAuditEntries(guestId)).resolves.toBe(auditEntriesBefore);
  });

  it("CA-14, RN-05, RF-HUE-06: no se anula", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await createGuest(actorUserId);
    await closeGuestWithEpicrisis(guestId);

    await expect(
      annulGuestAction(guestId, { reason: VALID_REASON }),
    ).resolves.toEqual({
      status: "rejected",
      message: GUEST_REJECTION_MESSAGES.closedByEpicrisis,
    });
    const view = await findGuest(guestId);
    expect(view?.annulment).toBeNull();
  });

  it("RF-EPI-07: la ficha, la edición, el resumen y el listado saben que el registro está cerrado", async () => {
    const actorUserId = await signInAsSuperUser();
    const closedGuestId = await createGuest(actorUserId);
    const openGuestId = await createGuest(actorUserId);
    await closeGuestWithEpicrisis(closedGuestId);

    await expect(findGuest(closedGuestId)).resolves.toMatchObject({
      isClosed: true,
    });
    await expect(findGuestToEdit(closedGuestId)).resolves.toMatchObject({
      isClosed: true,
    });
    await expect(findGuestSummary(closedGuestId)).resolves.toMatchObject({
      isClosed: true,
    });
    await expect(findGuestSummary(openGuestId)).resolves.toMatchObject({
      isClosed: false,
    });
    const list = await searchGuests({
      search: "",
      sort: DEFAULT_GUEST_SORT,
      page: 1,
      pageSize: 50,
      origin: null,
    });
    expect(list.items.map(({ id, isClosed }) => ({ id, isClosed }))).toEqual(
      expect.arrayContaining([
        { id: closedGuestId, isClosed: true },
        { id: openGuestId, isClosed: false },
      ]),
    );
  });

  it("RN-05: explica por qué un huésped no se puede modificar", () => {
    expect(findGuestLockMessage({ isAnnulled: false, isClosed: false })).toBe(
      null,
    );
    expect(findGuestLockMessage({ isAnnulled: false, isClosed: true })).toBe(
      GUEST_REJECTION_MESSAGES.closedByEpicrisis,
    );
    expect(findGuestLockMessage({ isAnnulled: true, isClosed: false })).toBe(
      GUEST_REJECTION_MESSAGES.annulled,
    );
  });

  it("RF-ENT-04, RF-ENT-05: identifica las entrevistas cuyo huésped tiene una epicrisis activa", async () => {
    const actorUserId = await signInAsSuperUser();
    const closedInterviewId = await insertFictitiousInterviewId();
    const openInterviewId = await insertFictitiousInterviewId();
    const accepted = await acceptAdmissionInterview(
      actorUserId,
      closedInterviewId,
    );
    await acceptAdmissionInterview(actorUserId, openInterviewId);
    if (accepted.status !== "success") {
      throw new Error("No se aceptó la entrevista de prueba.");
    }
    await closeGuestWithEpicrisis(accepted.guestId);

    await expect(
      listInterviewIdsWithClosedGuest([closedInterviewId, openInterviewId]),
    ).resolves.toEqual([closedInterviewId]);
    await expect(listInterviewIdsWithClosedGuest([])).resolves.toEqual([]);
  });
});
