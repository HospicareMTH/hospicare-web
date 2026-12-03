// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GUEST_REJECTION_MESSAGES } from "@/modules/guests";
import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FICTITIOUS_SUPER_USER,
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";
import { closeGuestWithEpicrisis } from "@/testing/epicrisis-closure";

import { registerMedicalOrderAction } from "./actions";
import { listMedicalOrders } from "./service";
import { medicalOrders } from "./tables";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const ORDER_TEXT = "GENERALES:\n1. Controlar signos vitales en cada turno.";
const HOUR_IN_MILLISECONDS = 3_600_000;
const SUPER_USER_ROLE_NAME = "Super user";

async function insertFictitiousGuestId(
  clinicalRecordNumber = 1,
): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin
        ) values (
          ${clinicalRecordNumber}, '2026-11-12', 'Persona', 'Ficticia',
          '1950-01-01', '11222333', 'Calle Ficticia 123', 'manual'
        )
        returning id`,
  );
  const [guest] = result.rows;
  if (!guest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  return guest.id;
}

function setEditWindow(value: string) {
  return getDatabase().execute(
    sql`update system_settings set value = ${value}::jsonb
        where key = 'medical_order_edit_window'`,
  );
}

async function findStoredMedicalOrder(guestId: string) {
  const [order] = await getDatabase()
    .select()
    .from(medicalOrders)
    .where(sql`${medicalOrders.guestId} = ${guestId}`);
  if (!order) {
    throw new Error("No se encontró la indicación de prueba.");
  }
  return order;
}

describe("indicaciones: registrar y consultar", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-IND-02, RF-IND-03, RN-20: registra la indicación firmada por el sistema y lo anota en el registro de actividad", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();

    const result = await registerMedicalOrderAction(guestId, {
      text: `  ${ORDER_TEXT}  `,
    });

    expect(result).toEqual({ status: "success" });
    await expect(listMedicalOrders(guestId)).resolves.toMatchObject([
      {
        text: ORDER_TEXT,
        authorUserId: actorUserId,
        authorName: "Ana Prueba",
        signature: SUPER_USER_ROLE_NAME,
        clarifications: [],
      },
    ]);
    const auditEntries = await getDatabase().execute<{
      action: string;
      actor_user_id: string;
    }>(
      sql`select action, actor_user_id from audit_log where resource = 'medical_order'`,
    );
    expect(auditEntries.rows).toEqual([
      { action: "medical_order.created", actor_user_id: actorUserId },
    ]);
  });

  it("RF-IND-03, RN-08: firma con la especialidad del profesional y no cambia si después cambia", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await getDatabase().execute(
      sql`insert into healthcare_professionals (full_name, specialty, email, is_active)
          values ('Ana Prueba', 'Medicina paliativa', ${FICTITIOUS_SUPER_USER.email}, true)`,
    );
    await registerMedicalOrderAction(guestId, { text: ORDER_TEXT });

    await getDatabase().execute(
      sql`update healthcare_professionals set specialty = 'Clínica médica'`,
    );

    await expect(listMedicalOrders(guestId)).resolves.toMatchObject([
      { signature: "Medicina paliativa" },
    ]);
  });

  it("RF-IND-02, RF-CFG-03: fija el límite con la ventana de indicaciones vigente al registrar", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await setEditWindow('{"mode": "duration", "amount": 2, "unit": "hours"}');

    await registerMedicalOrderAction(guestId, { text: ORDER_TEXT });
    await setEditWindow('{"mode": "immediate"}');

    const order = await findStoredMedicalOrder(guestId);
    expect(order.editableUntil.getTime() - order.createdAt.getTime()).toBe(
      2 * HOUR_IN_MILLISECONDS,
    );
  });

  it("RN-07: con bloqueo inmediato el límite es el mismo momento del registro", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await setEditWindow('{"mode": "immediate"}');

    await registerMedicalOrderAction(guestId, { text: ORDER_TEXT });

    const order = await findStoredMedicalOrder(guestId);
    expect(order.editableUntil).toEqual(order.createdAt);
  });

  it("RF-IND-01: lista de la más reciente a la más antigua, solo las del huésped y sin anuladas", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const otherGuestId = await insertFictitiousGuestId(2);
    await registerMedicalOrderAction(guestId, { text: "Primera indicación." });
    await registerMedicalOrderAction(otherGuestId, {
      text: "Indicación de otro huésped.",
    });
    await registerMedicalOrderAction(guestId, { text: "Segunda indicación." });
    await registerMedicalOrderAction(guestId, { text: "Tercera indicación." });
    await getDatabase().execute(
      sql`update medical_orders
          set annulled_at = now(), annulment_reason = 'Se cargó dos veces.'
          where text = 'Tercera indicación.'`,
    );

    const orders = await listMedicalOrders(guestId);

    expect(orders.map(({ text }) => text)).toEqual([
      "Segunda indicación.",
      "Primera indicación.",
    ]);
  });

  it("RF-IND-01: cada indicación trae sus notas aclaratorias, de la más antigua a la más reciente", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await registerMedicalOrderAction(guestId, { text: ORDER_TEXT });
    const { id: orderId } = await findStoredMedicalOrder(guestId);
    await getDatabase().execute(
      sql`insert into medical_order_clarifications (medical_order_id, signature, text, created_at)
          values (${orderId}, 'Enfermería', 'Primera nota ficticia.', '2026-11-20T10:00:00Z'),
                 (${orderId}, 'Enfermería', 'Segunda nota ficticia.', '2026-11-20T11:00:00Z')`,
    );

    const [order] = await listMedicalOrders(guestId);

    expect(order?.clarifications.map(({ text }) => text)).toEqual([
      "Primera nota ficticia.",
      "Segunda nota ficticia.",
    ]);
  });

  it("RF-IND-07: rechaza un texto corto junto al campo, sin registrar", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();

    await expect(
      registerMedicalOrderAction(guestId, { text: "Corta" }),
    ).resolves.toEqual({
      status: "invalid",
      fieldErrors: {
        text: ["La indicación debe tener al menos 10 caracteres."],
      },
    });
    await expect(
      registerMedicalOrderAction(guestId, { text: "a".repeat(10_001) }),
    ).resolves.toMatchObject({ status: "invalid" });
    await expect(listMedicalOrders(guestId)).resolves.toEqual([]);
  });

  it("RF-IND-02, RF-HUE-06: con el huésped anulado no se registra", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await getDatabase().execute(
      sql`update guests set annulled_at = now(), annulled_by_user_id = ${actorUserId},
                 annulment_reason = 'Carga duplicada por error'
          where id = ${guestId}`,
    );

    await expect(
      registerMedicalOrderAction(guestId, { text: ORDER_TEXT }),
    ).resolves.toEqual({
      status: "rejected",
      message: GUEST_REJECTION_MESSAGES.annulled,
    });
  });

  it("RN-05, RF-EPI-07, RF-IND-02: con epicrisis activa no se registra", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await closeGuestWithEpicrisis(guestId);

    await expect(
      registerMedicalOrderAction(guestId, { text: ORDER_TEXT }),
    ).resolves.toEqual({
      status: "rejected",
      message: GUEST_REJECTION_MESSAGES.closedByEpicrisis,
    });
    await expect(listMedicalOrders(guestId)).resolves.toEqual([]);
  });

  it("CA-24, RN-14: con permiso de ver y sin permiso de crear, el servidor rechaza el alta", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await restrictSignedInUserTo([
      "guests.records.view",
      "guests.medical_orders.view",
    ]);

    await expect(
      registerMedicalOrderAction(guestId, { text: ORDER_TEXT }),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    await expect(listMedicalOrders(guestId)).resolves.toEqual([]);
  });

  it("si el huésped no existe, avisa sin registrar", async () => {
    await signInAsSuperUser();

    await expect(
      registerMedicalOrderAction("00000000-0000-4000-8000-000000000009", {
        text: ORDER_TEXT,
      }),
    ).resolves.toEqual({
      status: "rejected",
      message: GUEST_REJECTION_MESSAGES.notFound,
    });
  });
});
