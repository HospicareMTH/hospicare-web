// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  type Permission,
  PERMISSION_GROUPS,
  type UserAccess,
} from "@/modules/access";
import { countActiveCatalogEntries } from "@/modules/catalogs";
import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";

import { getDataQualityReport } from "./service";

vi.mock("@/modules/catalogs", async (importOriginal) => {
  const catalogs = await importOriginal<typeof import("@/modules/catalogs")>();
  return {
    ...catalogs,
    countActiveCatalogEntries: vi.fn(catalogs.countActiveCatalogEntries),
  };
});

function createAccess(permissions: readonly Permission[]): UserAccess {
  return {
    userId: "usuario-ficticio",
    roleId: null,
    isSuperUser: false,
    permissions: new Set(permissions),
  };
}

const REPORT_READER = createAccess(["dashboard.data_quality.view"]);

function findActiveCount(
  entries: { slug: string; activeCount: number }[],
  slug: string,
): number | undefined {
  return entries.find((entry) => entry.slug === slug)?.activeCount;
}

async function findSeededOptionId(
  catalog: string,
  label: string,
): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`select id from catalog_options where catalog = ${catalog} and label = ${label}`,
  );
  const [option] = result.rows;
  if (!option) {
    throw new Error(`No existe la opción sembrada ${label}.`);
  }
  return option.id;
}

async function insertFictitiousInterview(
  healthInsuranceOptionId: string | null,
): Promise<void> {
  await getDatabase().execute(
    sql`insert into admission_interviews (
          interview_date, guest_first_name, guest_last_name, guest_birth_date,
          guest_dni, guest_address, information_awareness_option_id,
          religion_option_id, ecog_score_option_id, interviewee_full_name,
          oncological_treatment_option_id, health_insurance_option_id
        ) values (
          '2026-11-10', 'Persona', 'Ficticia', '1950-01-01', '11222333',
          'Calle Ficticia 123',
          ${await findSeededOptionId("information_awareness", "Total, conoce el diagnóstico y el pronóstico")},
          ${await findSeededOptionId("religion", "Ninguna")},
          ${await findSeededOptionId("ecog_score", "Asintomático, actividad normal")},
          'Familiar Ficticio',
          ${await findSeededOptionId("oncological_treatment", "No recibirá")},
          ${healthInsuranceOptionId}
        )`,
  );
}

async function insertFictitiousGuest(
  clinicalRecordNumber: number,
  healthInsuranceOptionId: string | null,
  isAnnulled: boolean,
): Promise<void> {
  await getDatabase().execute(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin, health_insurance_option_id,
          annulled_at, annulment_reason
        ) values (
          ${clinicalRecordNumber}, '2026-11-12', 'Persona', 'Ficticia',
          '1950-01-01', '11222333', 'Calle Ficticia 123', 'manual',
          ${healthInsuranceOptionId},
          ${isAnnulled ? sql`now()` : null},
          ${isAnnulled ? "Cargado por error en una prueba" : null}
        )`,
  );
}

describe("inicio: reporte Calidad de datos", () => {
  beforeEach(async () => {
    vi.mocked(countActiveCatalogEntries).mockClear();
    await resetTestDatabase();
  });

  it("RF-DAS-01, CA-20: sin su permiso no consulta ni devuelve el reporte", async () => {
    const accessWithoutReport = createAccess(
      PERMISSION_GROUPS.flatMap((group) =>
        group.permissions.map((permission) => permission.key),
      ).filter((permission) => permission !== "dashboard.data_quality.view"),
    );

    await expect(getDataQualityReport(accessWithoutReport)).resolves.toBeNull();
    expect(countActiveCatalogEntries).not.toHaveBeenCalled();
  });

  it("RF-DAS-02: cuenta las opciones activas de cada catálogo, incluidos los profesionales", async () => {
    const database = getDatabase();
    await database.execute(
      sql`update catalog_options set is_active = false where catalog = 'religion' and label = 'Otra'`,
    );
    await database.execute(
      sql`insert into healthcare_professionals (full_name, is_active) values ('Activo Ficticio', true), ('Inactivo Ficticio', false)`,
    );

    const report = await getDataQualityReport(REPORT_READER);
    const entries = report?.activeCatalogEntries ?? [];

    expect(entries.map((entry) => entry.slug).slice(0, 2)).toEqual([
      "vinculos",
      "profesionales-de-salud",
    ]);
    expect(entries).toHaveLength(28);
    expect(findActiveCount(entries, "vinculos")).toBe(8);
    expect(findActiveCount(entries, "religion")).toBe(6);
    expect(findActiveCount(entries, "cirugia")).toBe(0);
    expect(findActiveCount(entries, "profesionales-de-salud")).toBe(1);
    expect(entries.every((entry) => entry.href === null)).toBe(true);
  });

  it("RF-DAS-02, 7.2: suma los adjuntos clínicos vigentes de entrevistas y evaluaciones físicas", async () => {
    const report = await getDataQualityReport(REPORT_READER);

    expect(report?.attachments).toEqual({
      interviewAttachmentCount: 0,
      physicalEvaluationAttachmentCount: 0,
    });
  });

  it("RF-DAS-02, 7.2: muestra cuántas entrevistas y huéspedes vigentes tienen la obra social cargada", async () => {
    const healthInsuranceId = await findSeededOptionId(
      "health_insurance",
      "OSDE",
    );
    await insertFictitiousInterview(healthInsuranceId);
    await insertFictitiousInterview(null);
    await insertFictitiousGuest(1, healthInsuranceId, false);
    await insertFictitiousGuest(2, null, false);
    await insertFictitiousGuest(3, null, false);
    await insertFictitiousGuest(4, healthInsuranceId, true);

    const report = await getDataQualityReport(REPORT_READER);

    expect(report?.healthInsuranceCoverage).toEqual({
      interviews: { withHealthInsuranceCount: 1, activeCount: 2 },
      guests: { withHealthInsuranceCount: 1, activeCount: 3 },
    });
  });

  it("enlaza solo los catálogos que el rol puede ver", async () => {
    const report = await getDataQualityReport(
      createAccess([
        "dashboard.data_quality.view",
        "admin.religion_options.view",
      ]),
    );
    const linkedSlugs = report?.activeCatalogEntries
      .filter((entry) => entry.href !== null)
      .map((entry) => entry.slug);

    expect(linkedSlugs).toEqual(["religion"]);
  });
});
