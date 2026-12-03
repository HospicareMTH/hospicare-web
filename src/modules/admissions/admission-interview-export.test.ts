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

import { handleAdmissionInterviewsExportRequest } from "./export-route";
import {
  findSeededOptionId,
  insertHealthcareProfessional,
  insertInterview,
} from "./test-fixtures";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});

const CLIENT_IP = "203.0.113.62";
const MORE_THAN_ONE_PAGE = 160;

function buildRequest(queryString = ""): Request {
  return new Request(`http://localhost/admisiones/exportar${queryString}`, {
    headers: { "cf-connecting-ip": CLIENT_IP },
  });
}

async function readRows(response: Response): Promise<unknown[][]> {
  const workbook = new Workbook();
  await workbook.xlsx.load(await response.arrayBuffer());
  const worksheet = workbook.getWorksheet("Entrevistas");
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
        where action = 'admission_interview.list_exported' order by id`,
  );
  return result.rows;
}

describe("admisiones: exportación a Excel", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-ENT-01, RF-TAB-02: entrega todas las columnas del listado, con el vínculo en su propia columna", async () => {
    await signInAsSuperUser();
    await insertInterview({
      guestFirstName: "José",
      guestLastName: "Núñez",
      guestDni: "12345678",
      interviewDate: "2026-11-05",
      intervieweeFullName: "Ramón Ficticio",
      intervieweeRelationshipOptionId: await findSeededOptionId(
        "relationship",
        "Hija/o",
      ),
      primaryDoctorId: await insertHealthcareProfessional("Médica Ficticia"),
      referredBy: "Hospital de prueba",
    });

    const response =
      await handleAdmissionInterviewsExportRequest(buildRequest());

    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toMatch(
      /^attachment; filename="entrevistas-\d{4}-\d{2}-\d{2}\.xlsx"$/,
    );
    const [header, row] = await readRows(response);
    expect(header).toEqual([
      "Huésped",
      "DNI",
      "Fecha de entrevista",
      "Entrevistado",
      "Vínculo",
      "Médico de cabecera",
      "Derivado por",
      "Fecha de carga",
    ]);
    expect(row?.slice(0, 7)).toEqual([
      "José Núñez",
      "12.345.678",
      "2026-11-05T00:00:00.000Z",
      "Ramón Ficticio",
      "Hija/o",
      "Médica Ficticia",
      "Hospital de prueba",
    ]);
  });

  it("RF-TAB-02, R-19, R-10: exporta todas las filas del filtro y registra la búsqueda", async () => {
    await signInAsSuperUser();
    const doctorId = await insertHealthcareProfessional("Médica Ficticia");
    for (let index = 1; index <= MORE_THAN_ONE_PAGE; index += 1) {
      await insertInterview({
        guestFirstName: `Paciente ${index}`,
        primaryDoctorId: doctorId,
      });
    }
    await insertInterview({ guestFirstName: "Sin médico" });

    const response = await handleAdmissionInterviewsExportRequest(
      buildRequest(`?medico=${doctorId}&pagina=3`),
    );

    const rows = await readRows(response);
    expect(rows).toHaveLength(MORE_THAN_ONE_PAGE + 1);
    expect(rows.map((row) => row[0])).not.toContain("Sin médico Ficticia");
    await expect(listExportDetails()).resolves.toEqual([
      {
        resource: "admission_interview",
        details: {
          search: "",
          filters: { relationshipOptionId: null, primaryDoctorId: doctorId },
          sort: "-interviewDate",
          rowCount: MORE_THAN_ONE_PAGE,
        },
      },
    ]);
  });

  it.each([
    ["sin el permiso de exportar", ["admissions.interviews.view"]],
    ["sin el permiso de ver entrevistas", ["admissions.interviews.export"]],
  ])(
    "RN-14, RF-TAB-02: %s, el servidor rechaza la exportación y no la registra",
    async (_case, permissions) => {
      await signInAsSuperUser();
      await restrictSignedInUserTo(permissions);

      await expect(
        handleAdmissionInterviewsExportRequest(buildRequest()),
      ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
      await expect(listExportDetails()).resolves.toEqual([]);
    },
  );
});
