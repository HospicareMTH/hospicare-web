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

import { handleEpicrisesExportRequest } from "./export-route";
import {
  findSeededOptionId,
  insertEpicrisis,
  insertFictitiousGuestId,
} from "./test-fixtures";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});

const CLIENT_IP = "203.0.113.63";
const MORE_THAN_ONE_PAGE = 160;

function buildRequest(queryString = ""): Request {
  return new Request(`http://localhost/epicrisis/exportar${queryString}`, {
    headers: { "cf-connecting-ip": CLIENT_IP },
  });
}

async function readRows(response: Response): Promise<unknown[][]> {
  const workbook = new Workbook();
  await workbook.xlsx.load(await response.arrayBuffer());
  const worksheet = workbook.getWorksheet("Epicrisis");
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

async function listExportDetails(): Promise<unknown[]> {
  const result = await getDatabase().execute<{
    resource: string;
    details: unknown;
  }>(
    sql`select resource, details from audit_log
        where action = 'epicrisis.list_exported' order by id`,
  );
  return result.rows;
}

async function insertNamedEpicrisis(
  clinicalRecordNumber: number,
  firstName: string,
  dni: string,
  overrides: Parameters<typeof insertEpicrisis>[1] = {},
): Promise<void> {
  const guestId = await insertFictitiousGuestId(clinicalRecordNumber, {
    firstName,
    lastName: "Ficticia",
    dni,
  });
  await insertEpicrisis(guestId, {
    guestFirstName: firstName,
    guestLastName: "Ficticia",
    guestDni: dni,
    ...overrides,
  });
}

describe("epicrisis: exportación a Excel", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-EPI-01, RF-TAB-02: entrega todas las columnas del listado", async () => {
    await signInAsSuperUser();
    await insertNamedEpicrisis(1, "Rosa", "11222333", {
      reason: "death",
      deathPlace: "hospice",
      careStartDate: "2026-11-12",
      careEndDate: "2026-11-18",
      followUpDays: 6,
      healthInsuranceOptionId: await findSeededOptionId(
        "health_insurance",
        "OSDE",
      ),
      healthInsuranceLabel: "OSDE",
      issuerName: "Luis Médico",
      createdAt: new Date("2026-11-18T12:00:00.000Z"),
      editableUntil: new Date("2026-11-19T12:00:00.000Z"),
    });

    const response = await handleEpicrisesExportRequest(buildRequest());

    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toMatch(
      /^attachment; filename="epicrisis-\d{4}-\d{2}-\d{2}\.xlsx"$/,
    );
    const [header, row] = await readRows(response);
    expect(header).toEqual([
      "Huésped",
      "DNI",
      "Motivo",
      "Fin de atención",
      "Obra social",
      "Emitida",
      "Emitida por",
      "Estado",
    ]);
    expect(row).toEqual([
      "Rosa Ficticia",
      "11.222.333",
      "Fallecimiento",
      "2026-11-18T00:00:00.000Z",
      "OSDE",
      "2026-11-18T09:00:00.000Z",
      "Luis Médico",
      "Firme",
    ]);
  });

  it("RF-TAB-02, R-19, R-10: exporta todas las filas de la búsqueda y la registra", async () => {
    await signInAsSuperUser();
    for (let index = 1; index <= MORE_THAN_ONE_PAGE; index += 1) {
      await insertNamedEpicrisis(
        index,
        `Paciente ${index}`,
        String(30_000_000 + index),
      );
    }
    await insertNamedEpicrisis(900, "Rosa", "11222333");

    const response = await handleEpicrisesExportRequest(
      buildRequest("?buscar=paciente&orden=guestName&filas=150"),
    );

    const rows = await readRows(response);
    expect(rows).toHaveLength(MORE_THAN_ONE_PAGE + 1);
    expect(rows.map((row) => row[0])).not.toContain("Rosa Ficticia");
    await expect(listExportDetails()).resolves.toEqual([
      {
        resource: "epicrisis",
        details: {
          search: "paciente",
          filters: { status: null },
          sort: "guestName",
          rowCount: MORE_THAN_ONE_PAGE,
        },
      },
    ]);
  });

  it.each([
    ["sin el permiso de exportar", ["epicrises.records.view"]],
    ["sin el permiso de ver epicrisis", ["epicrises.records.export"]],
  ])(
    "RN-14, RF-TAB-02: %s, el servidor rechaza la exportación y no la registra",
    async (_case, permissions) => {
      await signInAsSuperUser();
      await restrictSignedInUserTo(permissions);

      await expect(
        handleEpicrisesExportRequest(buildRequest()),
      ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
      await expect(listExportDetails()).resolves.toEqual([]);
    },
  );
});
