// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { recordDocumentAccess } from "@/modules/audit";
import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FICTITIOUS_SUPER_USER,
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";
import { closeGuestWithEpicrisis } from "@/testing/epicrisis-closure";

import { annulMedicalOrderAction, registerMedicalOrderAction } from "./actions";
import { buildMedicalOrderPdfContent } from "./pdf/medical-order-pdf";
import { handleMedicalOrderPdfRequest } from "./pdf-route";
import { findMedicalOrderDocument, listMedicalOrders } from "./service";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/modules/audit", async (importOriginal) => {
  const audit = await importOriginal<typeof import("@/modules/audit")>();
  return { ...audit, recordDocumentAccess: vi.fn(audit.recordDocumentAccess) };
});

const CLIENT_IP = "203.0.113.51";
const ORDER_TEXT = "GENERALES:\n1. Controlar signos vitales en cada turno.";
const UNKNOWN_MEDICAL_ORDER_ID = "00000000-0000-4000-8000-000000000099";
const NOT_AVAILABLE_MESSAGE =
  "Esta indicación ya no está en el historial. Actualizá la pantalla.";

async function insertNamedGuestId(clinicalRecordNumber = 1): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin
        ) values (
          ${clinicalRecordNumber}, '2026-11-12', 'José María', 'Núñez',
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

async function registerOrder(guestId: string): Promise<string> {
  await registerMedicalOrderAction(guestId, { text: ORDER_TEXT });
  const [medicalOrder] = await listMedicalOrders(guestId);
  if (!medicalOrder) {
    throw new Error("No se registró la indicación de prueba.");
  }
  return medicalOrder.id;
}

function buildRequest(guestId: string, medicalOrderId: string): Request {
  return new Request(
    `http://localhost/huespedes/${guestId}/indicaciones/${medicalOrderId}/pdf`,
    {
      headers: {
        "cf-connecting-ip": CLIENT_IP,
        "user-agent": "Navegador de prueba",
      },
    },
  );
}

type PrintEntry = {
  action: string;
  operation: string;
  actor_user_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
};

async function listPrintEntries(): Promise<PrintEntry[]> {
  const result = await getDatabase().execute<PrintEntry>(
    sql`select action, operation, actor_user_id, ip_address, user_agent
        from audit_log where action = 'medical_order.printed' order by id`,
  );
  return result.rows;
}

describe("indicaciones: impresión", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-IND-08, RNF-06, RNF-20, R-10: entrega el PDF sin caché ni indexación y registra quién lo imprimió", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertNamedGuestId();
    const medicalOrderId = await registerOrder(guestId);

    const response = await handleMedicalOrderPdfRequest(
      buildRequest(guestId, medicalOrderId),
      guestId,
      medicalOrderId,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(response.headers.get("content-disposition")).toMatch(
      /^inline; filename="indicaciones-nunez-jose-maria-\d{8}-\d{4}\.pdf"$/,
    );
    const body = Buffer.from(await response.arrayBuffer());
    expect(body.subarray(0, 5).toString()).toBe("%PDF-");
    await expect(listPrintEntries()).resolves.toEqual([
      {
        action: "medical_order.printed",
        operation: "access",
        actor_user_id: actorUserId,
        ip_address: CLIENT_IP,
        user_agent: "Navegador de prueba",
      },
    ]);
  });

  it("RF-DOC-07, R-12: una indicación anulada también se imprime, con quién la anuló y por qué", async () => {
    await signInAsSuperUser();
    const guestId = await insertNamedGuestId();
    const medicalOrderId = await registerOrder(guestId);
    await annulMedicalOrderAction(medicalOrderId, {
      reason: "Cargada en el huésped equivocado",
    });

    const medicalOrder = await findMedicalOrderDocument(
      guestId,
      medicalOrderId,
    );
    const response = await handleMedicalOrderPdfRequest(
      buildRequest(guestId, medicalOrderId),
      guestId,
      medicalOrderId,
    );

    expect(medicalOrder?.annulment).toMatchObject({
      responsibleLabel: "Ana Prueba",
      reason: "Cargada en el huésped equivocado",
    });
    expect(response.status).toBe(200);
    await expect(listPrintEntries()).resolves.toHaveLength(1);
  });

  it("RF-IND-08, RN-05: con epicrisis activa la indicación se sigue imprimiendo", async () => {
    await signInAsSuperUser();
    const guestId = await insertNamedGuestId();
    const medicalOrderId = await registerOrder(guestId);
    await closeGuestWithEpicrisis(guestId);

    const response = await handleMedicalOrderPdfRequest(
      buildRequest(guestId, medicalOrderId),
      guestId,
      medicalOrderId,
    );

    expect(response.status).toBe(200);
  });

  it("RF-DOC-07, RN-08: el PDF firma con el nombre y la matrícula vigentes al registrarla, aunque después cambien", async () => {
    const actorUserId = await signInAsSuperUser();
    await getDatabase().execute(
      sql`insert into healthcare_professionals (full_name, specialty, license_number, email, is_active)
          values ('Ana Prueba', 'Medicina paliativa', 'MN 12345', ${FICTITIOUS_SUPER_USER.email}, true)`,
    );
    const guestId = await insertNamedGuestId();
    const medicalOrderId = await registerOrder(guestId);
    await getDatabase().execute(
      sql`update healthcare_professionals set license_number = 'MN 99999'`,
    );
    await getDatabase().execute(
      sql`update users set name = 'Ana Cambiada' where id = ${actorUserId}`,
    );

    const medicalOrder = await findMedicalOrderDocument(
      guestId,
      medicalOrderId,
    );
    if (!medicalOrder) {
      throw new Error("Falta la indicación de prueba.");
    }

    expect(buildMedicalOrderPdfContent(medicalOrder).signatureLines).toEqual([
      "Ana Prueba",
      "Matrícula MN 12345",
    ]);
  });

  it("si la indicación no existe o es de otro huésped, avisa sin registrar una impresión", async () => {
    await signInAsSuperUser();
    const guestId = await insertNamedGuestId();
    const otherGuestId = await insertNamedGuestId(2);
    const medicalOrderId = await registerOrder(guestId);

    const unknown = await handleMedicalOrderPdfRequest(
      buildRequest(guestId, UNKNOWN_MEDICAL_ORDER_ID),
      guestId,
      UNKNOWN_MEDICAL_ORDER_ID,
    );
    const fromOtherGuest = await handleMedicalOrderPdfRequest(
      buildRequest(otherGuestId, medicalOrderId),
      otherGuestId,
      medicalOrderId,
    );
    const malformed = await handleMedicalOrderPdfRequest(
      buildRequest(guestId, "no-es-un-identificador"),
      guestId,
      "no-es-un-identificador",
    );

    for (const response of [unknown, fromOtherGuest, malformed]) {
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      await expect(response.text()).resolves.toBe(NOT_AVAILABLE_MESSAGE);
    }
    await expect(listPrintEntries()).resolves.toEqual([]);
  });

  it("R-10: si no se puede registrar la impresión, no entrega el PDF", async () => {
    await signInAsSuperUser();
    const guestId = await insertNamedGuestId();
    const medicalOrderId = await registerOrder(guestId);
    vi.mocked(recordDocumentAccess).mockRejectedValueOnce(
      new Error("Falla simulada del registro de actividad."),
    );
    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);

    const response = await handleMedicalOrderPdfRequest(
      buildRequest(guestId, medicalOrderId),
      guestId,
      medicalOrderId,
    );

    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).toBe(
      "text/plain; charset=utf-8",
    );
    await expect(response.text()).resolves.toBe(
      "No pudimos preparar el PDF de la indicación. Volvé a intentarlo.",
    );
  });

  it("RF-IND-08, RN-14: sin permiso de ver indicaciones, el servidor rechaza el PDF", async () => {
    await signInAsSuperUser();
    const guestId = await insertNamedGuestId();
    const medicalOrderId = await registerOrder(guestId);
    await restrictSignedInUserTo(["guests.records.view"]);

    await expect(
      handleMedicalOrderPdfRequest(
        buildRequest(guestId, medicalOrderId),
        guestId,
        medicalOrderId,
      ),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    await expect(listPrintEntries()).resolves.toEqual([]);
  });

  it("CA-24: con permiso de ver y sin permiso de crear, imprime", async () => {
    await signInAsSuperUser();
    const guestId = await insertNamedGuestId();
    const medicalOrderId = await registerOrder(guestId);
    await restrictSignedInUserTo([
      "guests.records.view",
      "guests.medical_orders.view",
    ]);

    const response = await handleMedicalOrderPdfRequest(
      buildRequest(guestId, medicalOrderId),
      guestId,
      medicalOrderId,
    );

    expect(response.status).toBe(200);
  });
});
