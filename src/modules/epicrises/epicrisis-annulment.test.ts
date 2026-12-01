// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getCurrentUser } from "@/modules/access";
import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";

import { annulEpicrisisAction, issueEpicrisisAction } from "./actions";
import type { EpicrisisInput } from "./schemas";
import {
  EPICRISIS_ANNULMENT_REJECTION_MESSAGES,
  findEpicrisis,
  findEpicrisisAnnulBlock,
} from "./service";
import { insertEpicrisis, insertFictitiousGuestId } from "./test-fixtures";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const DAY_IN_MILLISECONDS = 86_400_000;
const VALID_REASON = "Se emitió para otra persona.";

const VALID_INPUT: EpicrisisInput = {
  reason: "discharge",
  deathPlace: "",
  deathPlaceDetail: "",
  careStartDate: "2026-11-12",
  careEndDate: "2026-11-20",
  healthInsuranceOptionId: "",
  oncologicalDisease: "",
  metastasis: "",
  nonOncologicalDisease: "",
  diagnosisAwareness: "aware",
  hasLostFollowUp: false,
  hasConsultation: false,
  specialist: "",
  hasMultifamilyMeetings: false,
  hasFamilyMeeting: false,
  coordinator: "",
  hasSpiritualAssistance: false,
  spiritualAssistant: "",
  hasPsychologicalAssistance: false,
  psychologicalAssistant: "",
  hasOpioidTreatment: false,
  opioidType: "",
  opioidDemo: "",
  opioidRoute: "",
  hasMedicalEmergency: false,
  hasHomeNursing: false,
  hasFamilyCare: false,
  hasPermanentNursing: false,
  permanentNursingTime: "",
  hasOxygen: false,
  hasSecretionAspiration: false,
  hasOrthopedicBed: false,
  hasAirMattress: false,
  hydrationRoute: "oral",
  hasSedation: false,
  sedationMedicationOptionIds: [],
  sedationReasonOptionIds: [],
  sedationReasonOtherDetail: "",
  comment: "",
};

async function issue(guestId: string): Promise<string> {
  const result = await issueEpicrisisAction(guestId, VALID_INPUT);
  if (result.status !== "success" || !result.wasIssued) {
    throw new Error(`La emisión no se guardó: ${JSON.stringify(result)}`);
  }
  return result.epicrisisId;
}

async function loadView(epicrisisId: string) {
  const view = await findEpicrisis(epicrisisId);
  if (!view) {
    throw new Error("No se encontró la epicrisis de prueba.");
  }
  return view;
}

async function readGuestClosure(guestId: string): Promise<string | null> {
  const result = await getDatabase().execute<{
    active_epicrisis_id: string | null;
  }>(sql`select active_epicrisis_id from guests where id = ${guestId}`);
  return result.rows[0]?.active_epicrisis_id ?? null;
}

async function listAuditActions(resourceId: string): Promise<string[]> {
  const result = await getDatabase().execute<{ action: string }>(
    sql`select action from audit_log where resource_id = ${resourceId} order by id`,
  );
  return result.rows.map(({ action }) => action);
}

async function createOtherUserId(): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into users (id, name, email)
        values ('usuario-de-prueba-2', 'Otra Persona', 'otra.persona@hospicare.test')
        returning id`,
  );
  const [user] = result.rows;
  if (!user) {
    throw new Error("No se creó el otro usuario de prueba.");
  }
  return user.id;
}

describe("epicrisis: anulación", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("CA-16, RF-EPI-09, RN-06: anulada dentro del plazo, reabre el registro del huésped y deja emitir otra", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const epicrisisId = await issue(guestId);

    await expect(
      annulEpicrisisAction(epicrisisId, { reason: VALID_REASON }),
    ).resolves.toEqual({ status: "success" });

    await expect(loadView(epicrisisId)).resolves.toMatchObject({
      status: "annulled",
      annulment: { actorName: "Ana Prueba", reason: VALID_REASON },
      lastUpdate: null,
    });
    await expect(readGuestClosure(guestId)).resolves.toBeNull();
    await expect(listAuditActions(epicrisisId)).resolves.toEqual([
      "epicrisis.created",
      "epicrisis.annulled",
    ]);
    await expect(listAuditActions(guestId)).resolves.not.toContain(
      "guest.updated",
    );
    const secondEpicrisisId = await issue(guestId);
    await expect(readGuestClosure(guestId)).resolves.toBe(secondEpicrisisId);
  });

  it("RF-EPI-09: la anula cualquiera con el permiso, no solo quien la emitió", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const epicrisisId = await insertEpicrisis(guestId, {
      createdByUserId: await createOtherUserId(),
    });
    const { access } = await getCurrentUser();

    expect(findEpicrisisAnnulBlock(access, await loadView(epicrisisId))).toBe(
      null,
    );
    await expect(
      annulEpicrisisAction(epicrisisId, { reason: VALID_REASON }),
    ).resolves.toEqual({ status: "success" });
    await expect(readGuestClosure(guestId)).resolves.toBeNull();
  });

  it("R-20: el motivo necesita de 10 a 500 caracteres", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const epicrisisId = await issue(guestId);

    const result = await annulEpicrisisAction(epicrisisId, {
      reason: "Duplicada",
    });

    expect(result).toMatchObject({
      status: "invalid",
      fieldErrors: { reason: [expect.any(String)] },
    });
    await expect(readGuestClosure(guestId)).resolves.toBe(epicrisisId);
  });

  it("RF-EPI-09, R-15: pasado el límite ya no se anula y el registro sigue cerrado", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const now = Date.now();
    const epicrisisId = await insertEpicrisis(guestId, {
      createdAt: new Date(now - 2 * DAY_IN_MILLISECONDS),
      updatedAt: new Date(now - 2 * DAY_IN_MILLISECONDS),
      editableUntil: new Date(now - DAY_IN_MILLISECONDS),
    });
    const { access } = await getCurrentUser();

    expect(findEpicrisisAnnulBlock(access, await loadView(epicrisisId))).toBe(
      "outOfWindow",
    );
    await expect(
      annulEpicrisisAction(epicrisisId, { reason: VALID_REASON }),
    ).resolves.toEqual({
      status: "rejected",
      message: EPICRISIS_ANNULMENT_REJECTION_MESSAGES.outOfWindow,
    });
    await expect(readGuestClosure(guestId)).resolves.toBe(epicrisisId);
  });

  it("RN-07: con bloqueo inmediato no se puede anular", async () => {
    await signInAsSuperUser();
    await getDatabase().execute(
      sql`update system_settings set value = '{"mode": "immediate"}'
          where key = 'epicrisis_edit_window'`,
    );
    const epicrisisId = await issue(await insertFictitiousGuestId());

    await expect(
      annulEpicrisisAction(epicrisisId, { reason: VALID_REASON }),
    ).resolves.toEqual({
      status: "rejected",
      message: EPICRISIS_ANNULMENT_REJECTION_MESSAGES.outOfWindow,
    });
  });

  it("RF-EPI-09: si dos personas la anulan a la vez, solo una anulación se guarda", async () => {
    await signInAsSuperUser();
    const epicrisisId = await issue(await insertFictitiousGuestId());

    const results = await Promise.all([
      annulEpicrisisAction(epicrisisId, { reason: VALID_REASON }),
      annulEpicrisisAction(epicrisisId, {
        reason: "Se cargó con datos equivocados.",
      }),
    ]);

    expect(results).toContainEqual({ status: "success" });
    expect(results).toContainEqual({
      status: "rejected",
      message: EPICRISIS_ANNULMENT_REJECTION_MESSAGES.annulled,
    });
    await expect(listAuditActions(epicrisisId)).resolves.toEqual([
      "epicrisis.created",
      "epicrisis.annulled",
    ]);
  });

  it("RN-14: sin permiso de anular, el servidor rechaza y el registro sigue cerrado", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const epicrisisId = await issue(guestId);
    await restrictSignedInUserTo(["epicrises.records.view"]);
    const { access } = await getCurrentUser();

    expect(findEpicrisisAnnulBlock(access, await loadView(epicrisisId))).toBe(
      "missingPermission",
    );
    await expect(
      annulEpicrisisAction(epicrisisId, { reason: VALID_REASON }),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    await expect(readGuestClosure(guestId)).resolves.toBe(epicrisisId);
  });
});
