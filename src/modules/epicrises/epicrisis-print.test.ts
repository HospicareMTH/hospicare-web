// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { recordDocumentAccess } from "@/modules/audit";
import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";

import { handleEpicrisisPdfRequest } from "./pdf-route";
import { insertEpicrisis, insertFictitiousGuestId } from "./test-fixtures";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("@/modules/audit", async (importOriginal) => {
  const audit = await importOriginal<typeof import("@/modules/audit")>();
  return { ...audit, recordDocumentAccess: vi.fn(audit.recordDocumentAccess) };
});

const CLIENT_IP = "203.0.113.50";
const UNKNOWN_EPICRISIS_ID = "00000000-0000-4000-8000-000000000099";

function buildRequest(epicrisisId: string): Request {
  return new Request(`http://localhost/epicrisis/${epicrisisId}/pdf`, {
    headers: {
      "cf-connecting-ip": CLIENT_IP,
      "user-agent": "Navegador de prueba",
    },
  });
}

type PrintEntry = {
  action: string;
  operation: string;
  actor_user_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
};

async function listPrintEntries(epicrisisId: string): Promise<PrintEntry[]> {
  const result = await getDatabase().execute<PrintEntry>(
    sql`select action, operation, actor_user_id, ip_address, user_agent
        from audit_log
        where resource_id = ${epicrisisId} and action = 'epicrisis.printed'
        order by id`,
  );
  return result.rows;
}

async function insertNamedEpicrisis(
  overrides: Parameters<typeof insertEpicrisis>[1] = {},
): Promise<string> {
  const guestId = await insertFictitiousGuestId(1, {
    firstName: "José María",
    lastName: "Núñez",
    dni: "11222333",
  });
  return insertEpicrisis(guestId, {
    guestFirstName: "José María",
    guestLastName: "Núñez",
    createdAt: new Date("2026-11-20T14:30:00Z"),
    updatedAt: new Date("2026-11-20T14:30:00Z"),
    editableUntil: new Date("2026-11-21T14:30:00Z"),
    ...overrides,
  });
}

describe("epicrisis: impresión", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-EPI-10, RNF-06, RNF-08, R-10: entrega el PDF sin caché ni indexación y registra quién lo imprimió", async () => {
    const actorUserId = await signInAsSuperUser();
    const epicrisisId = await insertNamedEpicrisis();

    const response = await handleEpicrisisPdfRequest(
      buildRequest(epicrisisId),
      epicrisisId,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(response.headers.get("content-disposition")).toBe(
      'inline; filename="epicrisis-nunez-jose-maria-20261120.pdf"',
    );
    const body = Buffer.from(await response.arrayBuffer());
    expect(body.subarray(0, 5).toString()).toBe("%PDF-");
    await expect(listPrintEntries(epicrisisId)).resolves.toEqual([
      {
        action: "epicrisis.printed",
        operation: "access",
        actor_user_id: actorUserId,
        ip_address: CLIENT_IP,
        user_agent: "Navegador de prueba",
      },
    ]);
  });

  it("RF-EPI-10, 8.2: una epicrisis anulada también se imprime", async () => {
    const actorUserId = await signInAsSuperUser();
    const epicrisisId = await insertNamedEpicrisis({
      annulledAt: new Date("2026-11-20T16:00:00Z"),
      annulledByUserId: actorUserId,
      annulmentReason: "Se emitió para otra persona.",
    });

    const response = await handleEpicrisisPdfRequest(
      buildRequest(epicrisisId),
      epicrisisId,
    );

    expect(response.status).toBe(200);
    await expect(listPrintEntries(epicrisisId)).resolves.toHaveLength(1);
  });

  it("si la epicrisis no existe, avisa sin registrar una impresión", async () => {
    await signInAsSuperUser();

    const response = await handleEpicrisisPdfRequest(
      buildRequest(UNKNOWN_EPICRISIS_ID),
      UNKNOWN_EPICRISIS_ID,
    );

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    await expect(response.text()).resolves.toBe(
      "No encontramos esta epicrisis. Volvé a Epicrisis y buscala de nuevo.",
    );
    await expect(listPrintEntries(UNKNOWN_EPICRISIS_ID)).resolves.toEqual([]);
  });

  it("R-10: si no se puede registrar la impresión, no entrega el PDF", async () => {
    await signInAsSuperUser();
    const epicrisisId = await insertNamedEpicrisis();
    vi.mocked(recordDocumentAccess).mockRejectedValueOnce(
      new Error("Falla simulada del registro de actividad."),
    );
    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);

    const response = await handleEpicrisisPdfRequest(
      buildRequest(epicrisisId),
      epicrisisId,
    );

    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).toBe(
      "text/plain; charset=utf-8",
    );
    await expect(response.text()).resolves.toBe(
      "No pudimos preparar el PDF de la epicrisis. Volvé a intentarlo.",
    );
  });

  it("RN-14: sin permiso de ver epicrisis, el servidor rechaza el PDF", async () => {
    await signInAsSuperUser();
    const epicrisisId = await insertNamedEpicrisis();
    await restrictSignedInUserTo(["guests.records.view"]);

    await expect(
      handleEpicrisisPdfRequest(buildRequest(epicrisisId), epicrisisId),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    await expect(listPrintEntries(epicrisisId)).resolves.toEqual([]);
  });
});
