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

import { handleGuestsExportRequest } from "./export-route";
import {
  findSeededOptionId,
  insertFictitiousInterviewId,
  insertGuest,
} from "./test-fixtures";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});

const CLIENT_IP = "203.0.113.61";
const MORE_THAN_ONE_PAGE = 160;

function buildRequest(queryString = ""): Request {
  return new Request(`http://localhost/huespedes/exportar${queryString}`, {
    headers: {
      "cf-connecting-ip": CLIENT_IP,
      "user-agent": "Navegador de prueba",
    },
  });
}

async function readRows(response: Response): Promise<unknown[][]> {
  const workbook = new Workbook();
  await workbook.xlsx.load(await response.arrayBuffer());
  const worksheet = workbook.getWorksheet("Huéspedes");
  const rows: unknown[][] = [];
  worksheet?.eachRow((row) => {
    rows.push(
      Array.from({ length: worksheet.columnCount }, (_, index) => {
        const value = row.getCell(index + 1).value;
        return value instanceof Date ? value.toISOString() : value;
      }),
    );
  });
  return rows;
}

type ExportEntry = {
  action: string;
  operation: string;
  resource: string;
  resource_id: string | null;
  actor_user_id: string | null;
  ip_address: string | null;
  details: unknown;
};

async function listExportEntries(): Promise<ExportEntry[]> {
  const result = await getDatabase().execute<ExportEntry>(
    sql`select action, operation, resource, resource_id, actor_user_id,
               ip_address, details
        from audit_log
        where action = 'guest.list_exported'
        order by id`,
  );
  return result.rows;
}

describe("huéspedes: exportación a Excel", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-HUE-01, RF-TAB-02, RNF-06: entrega todas las columnas del listado sin caché", async () => {
    await signInAsSuperUser();
    await insertGuest({
      clinicalRecordNumber: 7,
      hospitalizationDate: "2026-11-12",
      firstName: "Rosa",
      lastName: "Ficticia",
      dni: "11222333",
      origin: "admission",
      admissionInterviewId: await insertFictitiousInterviewId(),
      healthInsuranceOptionId: await findSeededOptionId(
        "health_insurance",
        "OSDE",
      ),
      healthInsuranceMemberNumber: "123456",
    });

    const response = await handleGuestsExportRequest(buildRequest());

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(response.headers.get("content-disposition")).toMatch(
      /^attachment; filename="huespedes-\d{4}-\d{2}-\d{2}\.xlsx"$/,
    );
    const [header, row] = await readRows(response);
    expect(header).toEqual([
      "N.° de historia clínica",
      "Huésped",
      "DNI",
      "Fecha de internación",
      "Obra social",
      "N.° de afiliado",
      "Origen",
      "Fecha de carga",
    ]);
    expect(row?.slice(0, 7)).toEqual([
      7,
      "Rosa Ficticia",
      "11.222.333",
      "2026-11-12T00:00:00.000Z",
      "OSDE",
      "123456",
      "Admisión",
    ]);
  });

  it("RF-TAB-02, R-19: exporta todas las filas que cumplen la búsqueda y los filtros, no solo una página", async () => {
    await signInAsSuperUser();
    for (let index = 1; index <= MORE_THAN_ONE_PAGE; index += 1) {
      await insertGuest({
        clinicalRecordNumber: index,
        hospitalizationDate: "2026-11-12",
        firstName: "Paciente",
        lastName: `Ficticio ${index}`,
        dni: String(30_000_000 + index),
      });
    }
    await insertGuest({
      clinicalRecordNumber: 900,
      hospitalizationDate: "2026-11-13",
      firstName: "Rosa",
      lastName: "Otra",
      dni: "11222333",
      origin: "admission",
      admissionInterviewId: await insertFictitiousInterviewId(),
    });

    const response = await handleGuestsExportRequest(
      buildRequest("?buscar=ficticio&origen=sin-entrevista&pagina=2&filas=50"),
    );

    const rows = await readRows(response);
    expect(rows).toHaveLength(MORE_THAN_ONE_PAGE + 1);
    expect(rows.slice(1).map((row) => row[1])).not.toContain("Rosa Otra");
  });

  it("RF-TAB-02, R-10: registra quién exportó, con qué búsqueda y cuántas filas", async () => {
    const actorUserId = await signInAsSuperUser();
    await insertGuest({
      clinicalRecordNumber: 1,
      hospitalizationDate: "2026-11-12",
      firstName: "Rosa",
      lastName: "Ficticia",
      dni: "11222333",
    });

    await handleGuestsExportRequest(
      buildRequest("?buscar=rosa&origen=sin-entrevista&orden=dni"),
    );

    await expect(listExportEntries()).resolves.toEqual([
      {
        action: "guest.list_exported",
        operation: "access",
        resource: "guest",
        resource_id: null,
        actor_user_id: actorUserId,
        ip_address: CLIENT_IP,
        details: {
          search: "rosa",
          filters: { origin: "manual" },
          sort: "dni",
          rowCount: 1,
        },
      },
    ]);
  });

  it.each([
    ["sin el permiso de exportar", ["guests.records.view"]],
    ["sin el permiso de ver huéspedes", ["guests.records.export"]],
  ])(
    "RN-14, RF-TAB-02: %s, el servidor rechaza la exportación y no la registra",
    async (_case, permissions) => {
      await signInAsSuperUser();
      await restrictSignedInUserTo(permissions);

      await expect(
        handleGuestsExportRequest(buildRequest()),
      ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
      await expect(listExportEntries()).resolves.toEqual([]);
    },
  );
});
