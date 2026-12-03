// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";

const REGISTERED_AT = "2026-11-20T15:00:00Z";
const EDITABLE_UNTIL = "2026-11-21T15:00:00Z";
const ORDER_TEXT = "Controlar signos vitales en cada turno.";
const ANNULMENT_REASON = "Se cargó en el huésped equivocado.";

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

async function insertMedicalOrder(
  guestId: string,
  values: {
    text?: string;
    signature?: string;
    signerName?: string;
    editableUntil?: string;
  } = {},
): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into medical_orders (
          guest_id, signature, signer_name, text, created_at, editable_until, updated_at
        ) values (
          ${guestId}, ${values.signature ?? "Clínica médica"},
          ${values.signerName ?? "Ana Prueba"},
          ${values.text ?? ORDER_TEXT}, ${REGISTERED_AT},
          ${values.editableUntil ?? EDITABLE_UNTIL}, ${REGISTERED_AT}
        )
        returning id`,
  );
  const [order] = result.rows;
  if (!order) {
    throw new Error("No se creó la indicación de prueba.");
  }
  return order.id;
}

function insertClarification(medicalOrderId: string, text: string) {
  return getDatabase().execute(
    sql`insert into medical_order_clarifications (
          medical_order_id, signature, text, created_at
        ) values (${medicalOrderId}, 'Enfermería', ${text}, ${REGISTERED_AT})`,
  );
}

async function listAuditEntries(resource: string) {
  const result = await getDatabase().execute<{
    action: string;
    operation: string;
    previousText: string | null;
    newText: string | null;
  }>(
    sql`select action, operation,
               previous_value ->> 'text' as "previousText",
               new_value ->> 'text' as "newText"
        from audit_log where resource = ${resource} order by id`,
  );
  return result.rows;
}

describe("indicaciones: tablas", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-IND-02, RF-DOC-07: la base exige un texto de 10 a 10.000 caracteres, una firma y el nombre de quien firma", async () => {
    const guestId = await insertFictitiousGuestId();

    await expect(
      insertMedicalOrder(guestId, { text: "Corto" }),
    ).rejects.toMatchObject({
      cause: { constraint: "medical_orders_text_length" },
    });
    await expect(
      insertMedicalOrder(guestId, { text: "a".repeat(10_001) }),
    ).rejects.toMatchObject({
      cause: { constraint: "medical_orders_text_length" },
    });
    await expect(
      insertMedicalOrder(guestId, { signature: "" }),
    ).rejects.toMatchObject({
      cause: { constraint: "medical_orders_signature_present" },
    });
    await expect(
      insertMedicalOrder(guestId, { signerName: "" }),
    ).rejects.toMatchObject({
      cause: { constraint: "medical_orders_signer_name_present" },
    });
    await expect(
      insertMedicalOrder(guestId, { text: "a".repeat(10_000) }),
    ).resolves.toEqual(expect.any(String));
  });

  it("RF-CFG-03: el límite de edición no puede ser anterior al registro", async () => {
    const guestId = await insertFictitiousGuestId();

    await expect(
      insertMedicalOrder(guestId, { editableUntil: "2026-11-20T14:59:00Z" }),
    ).rejects.toMatchObject({
      cause: { constraint: "medical_orders_editable_until_after_creation" },
    });
  });

  it("RN-04, RF-IND-06: la anulación guarda fecha y motivo de 10 a 500 caracteres, juntos", async () => {
    const guestId = await insertFictitiousGuestId();
    const orderId = await insertMedicalOrder(guestId);

    await expect(
      getDatabase().execute(
        sql`update medical_orders set annulled_at = now() where id = ${orderId}`,
      ),
    ).rejects.toMatchObject({
      cause: { constraint: "medical_orders_annulment_completeness" },
    });
    await expect(
      getDatabase().execute(
        sql`update medical_orders
            set annulled_at = now(), annulment_reason = 'Corto'
            where id = ${orderId}`,
      ),
    ).rejects.toMatchObject({
      cause: { constraint: "medical_orders_annulment_reason_length" },
    });
  });

  it("RF-IND-05: la nota aclaratoria lleva de 10 a 5000 caracteres", async () => {
    const guestId = await insertFictitiousGuestId();
    const orderId = await insertMedicalOrder(guestId);

    await expect(
      insertClarification(orderId, "a".repeat(5001)),
    ).rejects.toMatchObject({
      cause: { constraint: "medical_order_clarifications_text_length" },
    });
    await expect(
      insertClarification(orderId, "a".repeat(5000)),
    ).resolves.toBeDefined();
  });

  it("sección 9: una indicación pertenece a un huésped que existe", async () => {
    await expect(
      insertMedicalOrder("00000000-0000-4000-8000-000000000009"),
    ).rejects.toMatchObject({
      cause: { constraint: "medical_orders_guest_fk" },
    });
  });

  it("RN-20, R-02: alta, cambio y anulación quedan en el registro de actividad con el valor anterior y el nuevo", async () => {
    const guestId = await insertFictitiousGuestId();
    const orderId = await insertMedicalOrder(guestId);
    const correctedText = "Controlar signos vitales cada 4 horas.";

    await getDatabase().execute(
      sql`update medical_orders set text = ${correctedText} where id = ${orderId}`,
    );
    await getDatabase().execute(
      sql`update medical_orders
          set annulled_at = now(), annulment_reason = ${ANNULMENT_REASON}
          where id = ${orderId}`,
    );
    await insertClarification(orderId, "Nota aclaratoria ficticia.");

    await expect(listAuditEntries("medical_order")).resolves.toEqual([
      {
        action: "medical_order.created",
        operation: "create",
        previousText: null,
        newText: ORDER_TEXT,
      },
      {
        action: "medical_order.updated",
        operation: "update",
        previousText: ORDER_TEXT,
        newText: correctedText,
      },
      {
        action: "medical_order.annulled",
        operation: "delete",
        previousText: correctedText,
        newText: correctedText,
      },
    ]);
    await expect(
      listAuditEntries("medical_order_clarification"),
    ).resolves.toEqual([
      {
        action: "medical_order_clarification.created",
        operation: "create",
        previousText: null,
        newText: "Nota aclaratoria ficticia.",
      },
    ]);
  });
});
