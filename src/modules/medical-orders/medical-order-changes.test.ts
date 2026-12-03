// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GUEST_REJECTION_MESSAGES } from "@/modules/guests";
import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";
import { closeGuestWithEpicrisis } from "@/testing/epicrisis-closure";

import {
  addMedicalOrderClarificationAction,
  annulMedicalOrderAction,
  registerMedicalOrderAction,
  updateMedicalOrderAction,
} from "./actions";
import {
  addMedicalOrderClarification,
  annulMedicalOrder,
  listMedicalOrders,
  MEDICAL_ORDER_REJECTION_MESSAGES,
  updateMedicalOrder,
} from "./service";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const ORDER_TEXT = "GENERALES:\n1. Controlar signos vitales en cada turno.";
const CORRECTED_TEXT =
  "GENERALES:\n1. Controlar signos vitales cada 6 horas y según necesidad.";
const CLARIFICATION_TEXT = "Se aclara que el control incluye saturación.";
const ANNULMENT_REASON = "Cargada en el huésped equivocado";
const OTHER_USER_ID = "otra-persona-de-prueba";

async function insertFictitiousGuestId(): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin
        ) values (
          1, '2026-11-12', 'Persona', 'Ficticia',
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

async function insertOtherUserWithUserRole(): Promise<void> {
  await getDatabase().execute(
    sql`insert into users (id, name, email)
        values (${OTHER_USER_ID}, 'Bruno Prueba', 'bruno.prueba@hospicare.test')`,
  );
  await getDatabase().execute(
    sql`insert into user_roles (user_id, role_id)
        select ${OTHER_USER_ID}, id from roles where system_key = 'user'`,
  );
}

async function registerOrder(guestId: string) {
  await registerMedicalOrderAction(guestId, { text: ORDER_TEXT });
  const [medicalOrder] = await listMedicalOrders(guestId);
  if (!medicalOrder) {
    throw new Error("No se registró la indicación de prueba.");
  }
  return medicalOrder;
}

function moveWindowToThePast(medicalOrderId: string) {
  return getDatabase().execute(
    sql`update medical_orders
        set created_at = now() - interval '2 days',
            updated_at = now() - interval '2 days',
            editable_until = now() - interval '1 day'
        where id = ${medicalOrderId}`,
  );
}

async function listAuditEntries(resourceId: string) {
  const result = await getDatabase().execute<{
    action: string;
    operation: string;
    previous_text: string | null;
    new_text: string | null;
  }>(
    sql`select action, operation,
               previous_value->>'text' as previous_text,
               new_value->>'text' as new_text
        from audit_log where resource_id = ${resourceId} order by id`,
  );
  return result.rows;
}

describe("indicaciones: editar, anular y notas aclaratorias", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-IND-04, RN-08, RN-20: el autor corrige el texto dentro de la ventana, la firma no cambia y queda el valor anterior", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const medicalOrder = await registerOrder(guestId);

    const result = await updateMedicalOrderAction(
      medicalOrder.id,
      medicalOrder.version,
      { text: CORRECTED_TEXT },
    );

    expect(result).toEqual({ status: "success" });
    const [updated] = await listMedicalOrders(guestId);
    expect(updated).toMatchObject({
      text: CORRECTED_TEXT,
      signature: medicalOrder.signature,
    });
    expect(updated?.updatedAt.getTime()).toBeGreaterThan(
      medicalOrder.registeredAt.getTime(),
    );
    const entries = await listAuditEntries(medicalOrder.id);
    expect(entries.at(-1)).toEqual({
      action: "medical_order.updated",
      operation: "update",
      previous_text: ORDER_TEXT,
      new_text: CORRECTED_TEXT,
    });
  });

  it("R-03, RF-IND-04, RF-IND-06: nadie más que el autor la corrige ni la anula", async () => {
    await signInAsSuperUser();
    await insertOtherUserWithUserRole();
    const guestId = await insertFictitiousGuestId();
    const medicalOrder = await registerOrder(guestId);

    const notAuthor = {
      status: "rejected",
      message: MEDICAL_ORDER_REJECTION_MESSAGES.notAuthor,
    };
    await expect(
      updateMedicalOrder(
        OTHER_USER_ID,
        medicalOrder.id,
        medicalOrder.version,
        CORRECTED_TEXT,
      ),
    ).resolves.toEqual(notAuthor);
    await expect(
      annulMedicalOrder(OTHER_USER_ID, medicalOrder.id, ANNULMENT_REASON),
    ).resolves.toEqual(notAuthor);
    await expect(listMedicalOrders(guestId)).resolves.toMatchObject([
      { text: ORDER_TEXT },
    ]);
  });

  it("CA-23, RF-IND-05: fuera de la ventana rechaza editar y anular, y admite una nota aclaratoria", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const registered = await registerOrder(guestId);
    await moveWindowToThePast(registered.id);
    const [medicalOrder] = await listMedicalOrders(guestId);
    if (!medicalOrder) {
      throw new Error("Falta la indicación de prueba.");
    }

    const outOfWindow = {
      status: "rejected",
      message: MEDICAL_ORDER_REJECTION_MESSAGES.outOfWindow,
    };
    await expect(
      updateMedicalOrderAction(medicalOrder.id, medicalOrder.version, {
        text: CORRECTED_TEXT,
      }),
    ).resolves.toEqual(outOfWindow);
    await expect(
      annulMedicalOrderAction(medicalOrder.id, { reason: ANNULMENT_REASON }),
    ).resolves.toEqual(outOfWindow);
    await expect(
      addMedicalOrderClarificationAction(medicalOrder.id, {
        text: CLARIFICATION_TEXT,
      }),
    ).resolves.toEqual({ status: "success" });
    await expect(listMedicalOrders(guestId)).resolves.toMatchObject([
      { text: ORDER_TEXT, clarifications: [{ text: CLARIFICATION_TEXT }] },
    ]);
  });

  it("RN-07: con bloqueo inmediato no se puede corregir después de registrarla", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await getDatabase().execute(
      sql`update system_settings set value = '{"mode": "immediate"}'::jsonb
          where key = 'medical_order_edit_window'`,
    );
    const medicalOrder = await registerOrder(guestId);

    await expect(
      updateMedicalOrderAction(medicalOrder.id, medicalOrder.version, {
        text: CORRECTED_TEXT,
      }),
    ).resolves.toEqual({
      status: "rejected",
      message: MEDICAL_ORDER_REJECTION_MESSAGES.outOfWindow,
    });
  });

  it("RF-IND-06, RN-04: el autor la anula con motivo, sale del historial y queda como baja", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const medicalOrder = await registerOrder(guestId);

    const result = await annulMedicalOrderAction(medicalOrder.id, {
      reason: ANNULMENT_REASON,
    });

    expect(result).toEqual({ status: "success" });
    await expect(listMedicalOrders(guestId)).resolves.toEqual([]);
    const entries = await listAuditEntries(medicalOrder.id);
    expect(entries.at(-1)).toMatchObject({
      action: "medical_order.annulled",
      operation: "delete",
    });
    const notAvailable = {
      status: "rejected",
      message: MEDICAL_ORDER_REJECTION_MESSAGES.notAvailable,
    };
    await expect(
      updateMedicalOrderAction(medicalOrder.id, medicalOrder.version, {
        text: CORRECTED_TEXT,
      }),
    ).resolves.toEqual(notAvailable);
    await expect(
      addMedicalOrderClarificationAction(medicalOrder.id, {
        text: CLARIFICATION_TEXT,
      }),
    ).resolves.toEqual(notAvailable);
  });

  it("RF-IND-06: la anulación exige un motivo de al menos 10 caracteres", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const medicalOrder = await registerOrder(guestId);

    await expect(
      annulMedicalOrderAction(medicalOrder.id, { reason: "Error" }),
    ).resolves.toEqual({
      status: "invalid",
      fieldErrors: { reason: ["El motivo debe tener al menos 10 caracteres."] },
    });
    await expect(listMedicalOrders(guestId)).resolves.toHaveLength(1);
  });

  it("RF-IND-04: rechaza los cambios si la indicación cambió mientras se editaba", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const medicalOrder = await registerOrder(guestId);
    await updateMedicalOrderAction(medicalOrder.id, medicalOrder.version, {
      text: CORRECTED_TEXT,
    });

    await expect(
      updateMedicalOrderAction(medicalOrder.id, medicalOrder.version, {
        text: ORDER_TEXT,
      }),
    ).resolves.toEqual({
      status: "rejected",
      message: MEDICAL_ORDER_REJECTION_MESSAGES.changedMeanwhile,
    });
  });

  it("RF-IND-05, RN-08, RN-20: otra persona agrega notas firmadas con su criterio, en orden de carga", async () => {
    await signInAsSuperUser();
    await insertOtherUserWithUserRole();
    const guestId = await insertFictitiousGuestId();
    const medicalOrder = await registerOrder(guestId);

    await addMedicalOrderClarification(
      OTHER_USER_ID,
      medicalOrder.id,
      CLARIFICATION_TEXT,
    );
    await addMedicalOrderClarificationAction(medicalOrder.id, {
      text: "Se avisó a enfermería del turno noche.",
    });

    const [withClarifications] = await listMedicalOrders(guestId);
    expect(withClarifications?.clarifications).toMatchObject([
      {
        text: CLARIFICATION_TEXT,
        signature: "Usuario",
        authorName: "Bruno Prueba",
      },
      {
        text: "Se avisó a enfermería del turno noche.",
        signature: "Super user",
      },
    ]);
    const auditEntries = await getDatabase().execute<{ total: number }>(
      sql`select count(*)::int as total from audit_log
          where action = 'medical_order_clarification.created'`,
    );
    expect(auditEntries.rows[0]?.total).toBe(2);
  });

  it("RF-IND-05: la nota aclaratoria admite de 10 a 5000 caracteres", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const medicalOrder = await registerOrder(guestId);

    await expect(
      addMedicalOrderClarificationAction(medicalOrder.id, { text: "Corta" }),
    ).resolves.toEqual({
      status: "invalid",
      fieldErrors: {
        text: ["La nota aclaratoria debe tener al menos 10 caracteres."],
      },
    });
    await expect(
      addMedicalOrderClarificationAction(medicalOrder.id, {
        text: "a".repeat(5001),
      }),
    ).resolves.toMatchObject({ status: "invalid" });
    await expect(
      addMedicalOrderClarificationAction(medicalOrder.id, {
        text: "a".repeat(5000),
      }),
    ).resolves.toEqual({ status: "success" });
  });

  it("RF-IND-05: la base no deja modificar una nota aclaratoria", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const medicalOrder = await registerOrder(guestId);
    await addMedicalOrderClarificationAction(medicalOrder.id, {
      text: CLARIFICATION_TEXT,
    });

    await expect(
      getDatabase().execute(
        sql`update medical_order_clarifications set text = 'Texto cambiado a mano'`,
      ),
    ).rejects.toMatchObject({ cause: { code: "42501" } });
  });

  it("RF-IND-05, RF-HUE-06: con el huésped anulado no se corrige, no se anula ni se agregan notas", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const medicalOrder = await registerOrder(guestId);
    await getDatabase().execute(
      sql`update guests set annulled_at = now(), annulled_by_user_id = ${actorUserId},
                 annulment_reason = 'Carga duplicada por error'
          where id = ${guestId}`,
    );

    const annulled = {
      status: "rejected",
      message: GUEST_REJECTION_MESSAGES.annulled,
    };
    await expect(
      updateMedicalOrderAction(medicalOrder.id, medicalOrder.version, {
        text: CORRECTED_TEXT,
      }),
    ).resolves.toEqual(annulled);
    await expect(
      annulMedicalOrderAction(medicalOrder.id, { reason: ANNULMENT_REASON }),
    ).resolves.toEqual(annulled);
    await expect(
      addMedicalOrderClarificationAction(medicalOrder.id, {
        text: CLARIFICATION_TEXT,
      }),
    ).resolves.toEqual(annulled);
  });

  it("RN-05, RF-IND-04, RF-IND-05: con epicrisis activa no se corrige, no se anula ni se agregan notas, aun dentro de la ventana", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const medicalOrder = await registerOrder(guestId);
    await closeGuestWithEpicrisis(guestId);

    const closed = {
      status: "rejected",
      message: GUEST_REJECTION_MESSAGES.closedByEpicrisis,
    };
    await expect(
      updateMedicalOrderAction(medicalOrder.id, medicalOrder.version, {
        text: CORRECTED_TEXT,
      }),
    ).resolves.toEqual(closed);
    await expect(
      annulMedicalOrderAction(medicalOrder.id, { reason: ANNULMENT_REASON }),
    ).resolves.toEqual(closed);
    await expect(
      addMedicalOrderClarificationAction(medicalOrder.id, {
        text: CLARIFICATION_TEXT,
      }),
    ).resolves.toEqual(closed);
    const [saved] = await listMedicalOrders(guestId);
    expect(saved).toMatchObject({ text: ORDER_TEXT, clarifications: [] });
  });

  it("RN-14: sin permiso de modificar ni de anular el servidor rechaza", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const medicalOrder = await registerOrder(guestId);
    await restrictSignedInUserTo([
      "guests.records.view",
      "guests.medical_orders.view",
      "guests.medical_orders.create",
    ]);

    await expect(
      updateMedicalOrderAction(medicalOrder.id, medicalOrder.version, {
        text: CORRECTED_TEXT,
      }),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    await expect(
      annulMedicalOrderAction(medicalOrder.id, { reason: ANNULMENT_REASON }),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
  });

  it("RF-IND-05, RN-14: sin permiso de crear indicaciones el servidor rechaza la nota", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const medicalOrder = await registerOrder(guestId);
    await restrictSignedInUserTo([
      "guests.records.view",
      "guests.medical_orders.view",
      "guests.medical_orders.update",
      "guests.medical_orders.annul",
    ]);

    await expect(
      addMedicalOrderClarificationAction(medicalOrder.id, {
        text: CLARIFICATION_TEXT,
      }),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    await expect(listMedicalOrders(guestId)).resolves.toMatchObject([
      { clarifications: [] },
    ]);
  });
});
