// @vitest-environment node

import { sql } from "drizzle-orm";
import { Workbook } from "exceljs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";

import { handleActivityLogExportRequest } from "./export-route";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});

const CLIENT_IP = "203.0.113.64";
const MORE_THAN_ONE_PAGE = 160;
// SC-10: un volumen grande y ficticio para comprobar que la exportación entra en el límite de respuesta.
const LARGE_VOLUME = 50_000;
const RESPONSE_LIMIT_MILLISECONDS = 125_000;

function buildRequest(queryString = ""): Request {
  return new Request(
    `http://localhost/admin/actividad/exportar${queryString}`,
    { headers: { "cf-connecting-ip": CLIENT_IP } },
  );
}

async function insertEntries(
  amount: number,
  { action, resource }: { action: string; resource: string },
): Promise<void> {
  await getDatabase().execute(
    sql`insert into audit_log
          (action, operation, resource, status, ip_address, occurred_at)
        select ${action}, 'update'::audit_operation, ${resource},
               'success'::audit_status, '203.0.113.200',
               timestamptz '2026-11-10 12:00:00-03' + make_interval(secs => serie)
        from generate_series(1, ${amount}) as serie`,
  );
}

async function readWorksheetRowCount(response: Response): Promise<number> {
  const workbook = new Workbook();
  await workbook.xlsx.load(await response.arrayBuffer());
  return workbook.getWorksheet("Registro de actividad")?.rowCount ?? 0;
}

async function listExportDetails(): Promise<unknown[]> {
  const result = await getDatabase().execute<{
    resource: string;
    details: unknown;
  }>(
    sql`select resource, details from audit_log
        where action = 'audit_log.list_exported' order by id`,
  );
  return result.rows;
}

describe("registro de actividad: exportación a Excel", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-LOG-02, RF-TAB-02: entrega todas las columnas del listado", async () => {
    await signInAsSuperUser();
    await insertEntries(1, {
      action: "guest.updated",
      resource: "guest",
    });

    const response = await handleActivityLogExportRequest(
      buildRequest("?recurso=huesped"),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toMatch(
      /^attachment; filename="registro-de-actividad-\d{4}-\d{2}-\d{2}\.xlsx"$/,
    );
    const workbook = new Workbook();
    await workbook.xlsx.load(await response.arrayBuffer());
    const worksheet = workbook.getWorksheet("Registro de actividad");
    expect(worksheet?.getRow(1).values).toEqual([
      undefined,
      "Fecha",
      "Acción",
      "Responsable",
      "Estado",
      "Operación",
      "Recurso",
      "Usuario afectado",
      "IP",
      "Navegador",
    ]);
    expect(worksheet?.getRow(2).getCell(1).value).toEqual(
      new Date("2026-11-10T12:00:01Z"),
    );
    expect(
      [2, 3, 4, 5, 6, 8].map(
        (column) => worksheet?.getRow(2).getCell(column).value,
      ),
    ).toEqual([
      "Huésped actualizado",
      "Sistema",
      "Completada",
      "Actualización",
      "Huésped",
      "203.0.113.200",
    ]);
  });

  it("RF-TAB-02, R-19, R-10: exporta todas las entradas del filtro y registra la exportación", async () => {
    await signInAsSuperUser();
    await insertEntries(MORE_THAN_ONE_PAGE, {
      action: "guest.updated",
      resource: "guest",
    });
    await insertEntries(3, { action: "role.updated", resource: "role" });

    const response = await handleActivityLogExportRequest(
      buildRequest("?recurso=huesped&operacion=actualizacion&pagina=2"),
    );

    await expect(readWorksheetRowCount(response)).resolves.toBe(
      MORE_THAN_ONE_PAGE + 1,
    );
    await expect(listExportDetails()).resolves.toEqual([
      {
        resource: "audit_log",
        details: {
          search: "",
          filters: { operation: "update", resource: "guest" },
          sort: "-occurredAt",
          rowCount: MORE_THAN_ONE_PAGE,
        },
      },
    ]);
  });

  it(
    "SC-10, RF-TAB-02: exporta 50.000 entradas antes del límite de respuesta",
    async () => {
      await signInAsSuperUser();
      await insertEntries(LARGE_VOLUME, {
        action: "guest.updated",
        resource: "guest",
      });

      const startedAt = performance.now();
      const response = await handleActivityLogExportRequest(
        buildRequest("?recurso=huesped"),
      );
      const elapsed = performance.now() - startedAt;

      expect(response.status).toBe(200);
      expect(elapsed).toBeLessThan(RESPONSE_LIMIT_MILLISECONDS);
      await expect(listExportDetails()).resolves.toEqual([
        expect.objectContaining({
          details: expect.objectContaining({ rowCount: LARGE_VOLUME }),
        }),
      ]);
    },
    RESPONSE_LIMIT_MILLISECONDS + 60_000,
  );

  it.each([
    ["sin el permiso de exportar", ["admin.logs.view"]],
    ["sin el permiso de ver el registro", ["admin.logs.export"]],
  ])(
    "RN-14, RF-TAB-02: %s, el servidor rechaza la exportación y no la registra",
    async (_case, permissions) => {
      await signInAsSuperUser();
      await restrictSignedInUserTo(permissions);

      await expect(
        handleActivityLogExportRequest(buildRequest()),
      ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
      await expect(listExportDetails()).resolves.toEqual([]);
    },
  );
});
