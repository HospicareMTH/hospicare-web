// @vitest-environment node

import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";

import {
  DEFAULT_EPICRISIS_SORT,
  type EpicrisisListQuery,
  parseEpicrisisListQuery,
} from "./schemas";
import { searchEpicrises } from "./service";
import { epicrises } from "./tables";
import {
  findSeededOptionId,
  insertEpicrisis,
  insertFictitiousGuestId,
} from "./test-fixtures";

const CARE_START_DATE = "2026-11-12";

function buildQuery(
  overrides: Partial<EpicrisisListQuery> = {},
): EpicrisisListQuery {
  return {
    search: "",
    sort: DEFAULT_EPICRISIS_SORT,
    page: 1,
    pageSize: 50,
    status: null,
    ...overrides,
  };
}

async function listNames(overrides: Partial<EpicrisisListQuery> = {}) {
  const page = await searchEpicrises(buildQuery(overrides));
  return page.items.map((epicrisis) => epicrisis.guestFullName);
}

async function insertFictitiousEpicrises(): Promise<{ rosaId: string }> {
  const rosaGuestId = await insertFictitiousGuestId(1, {
    firstName: "Rosa",
    lastName: "Ficticia",
    dni: "11222333",
  });
  const joseGuestId = await insertFictitiousGuestId(2, {
    firstName: "José",
    lastName: "Ejemplo",
    dni: "9876543",
  });
  const angelaGuestId = await insertFictitiousGuestId(3, {
    firstName: "Ángela",
    lastName: "Prueba",
    dni: "22333444",
  });

  const rosaId = await insertEpicrisis(rosaGuestId, {
    guestFirstName: "Rosa",
    guestLastName: "Ficticia",
    guestDni: "11222333",
    healthInsuranceOptionId: await findSeededOptionId(
      "health_insurance",
      "OSDE",
    ),
    healthInsuranceLabel: "OSDE",
    oncologicalDisease: "Cáncer de pulmón",
  });
  await insertEpicrisis(joseGuestId, {
    guestFirstName: "José",
    guestLastName: "Ejemplo",
    guestDni: "9876543",
    reason: "death",
    deathPlace: "hospice",
    careStartDate: CARE_START_DATE,
    careEndDate: "2026-11-18",
    followUpDays: 6,
    nonOncologicalDisease: "Insuficiencia cardíaca",
    issuerName: "Luis Médico",
    createdAt: new Date("2026-11-18T12:00:00.000Z"),
    editableUntil: new Date("2026-11-19T12:00:00.000Z"),
  });
  await insertEpicrisis(angelaGuestId, {
    guestFirstName: "Ángela",
    guestLastName: "Prueba",
    guestDni: "22333444",
    careStartDate: CARE_START_DATE,
    careEndDate: "2026-11-19",
    followUpDays: 7,
    createdAt: new Date("2026-11-19T12:00:00.000Z"),
    editableUntil: new Date("2026-11-20T12:00:00.000Z"),
    annulledAt: new Date("2026-11-19T15:00:00.000Z"),
    annulmentReason: "Se emitió con el motivo equivocado.",
  });
  return { rosaId };
}

describe("epicrisis: listado", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-EPI-01: muestra todas, con su estado, de la emisión más reciente a la más antigua", async () => {
    await insertFictitiousEpicrises();

    const page = await searchEpicrises(buildQuery());

    expect(page.totalCount).toBe(3);
    expect(page.items).toMatchObject([
      {
        guestFullName: "Rosa Ficticia",
        guestDni: "11222333",
        reason: "discharge",
        careEndDate: "2026-11-20",
        healthInsuranceLabel: "OSDE",
        issuerName: "Ana Prueba",
        status: "editable",
      },
      { guestFullName: "Ángela Prueba", status: "annulled" },
      {
        guestFullName: "José Ejemplo",
        reason: "death",
        issuerName: "Luis Médico",
        status: "firm",
      },
    ]);
  });

  it.each([
    ["el nombre sin acentos", "angela", ["Ángela Prueba"]],
    ["el DNI escrito con puntos", "11.222.333", ["Rosa Ficticia"]],
    ["la obra social", "osde", ["Rosa Ficticia"]],
    ["la enfermedad", "cardiaca", ["José Ejemplo"]],
    ["quien la emitió", "LUIS", ["José Ejemplo"]],
  ])("RF-EPI-01: busca por %s", async (_case, search, expectedNames) => {
    await insertFictitiousEpicrises();

    await expect(listNames({ search })).resolves.toEqual(expectedNames);
  });

  it.each([
    ["editable", ["Rosa Ficticia"]],
    ["firm", ["José Ejemplo"]],
    ["annulled", ["Ángela Prueba"]],
  ] as const)(
    "RF-EPI-01: filtra por el estado %s",
    async (status, expectedNames) => {
      await insertFictitiousEpicrises();

      await expect(listNames({ status })).resolves.toEqual(expectedNames);
    },
  );

  it("RF-EPI-08, 8.2: pasado el límite de edición queda firme", async () => {
    const { rosaId } = await insertFictitiousEpicrises();

    await getDatabase()
      .update(epicrises)
      .set({
        createdAt: new Date("2026-11-20T12:00:00.000Z"),
        editableUntil: new Date("2026-11-21T12:00:00.000Z"),
      })
      .where(eq(epicrises.id, rosaId));

    await expect(listNames({ status: "firm" })).resolves.toEqual([
      "Rosa Ficticia",
      "José Ejemplo",
    ]);
  });

  it.each([
    [
      "huésped",
      "guestName",
      ["Ángela Prueba", "José Ejemplo", "Rosa Ficticia"],
    ],
    [
      "fecha de fin",
      "careEndDate",
      ["José Ejemplo", "Ángela Prueba", "Rosa Ficticia"],
    ],
    ["estado", "status", ["Rosa Ficticia", "José Ejemplo", "Ángela Prueba"]],
  ] as const)("RF-EPI-01: ordena por %s", async (_case, key, expectedNames) => {
    await insertFictitiousEpicrises();

    await expect(
      listNames({ sort: { key, isDescending: false } }),
    ).resolves.toEqual(expectedNames);
  });

  it("RF-TAB-01: pagina y ajusta una página fuera de rango", async () => {
    await insertFictitiousEpicrises();

    const secondPage = await searchEpicrises(
      buildQuery({ pageSize: 2, page: 2 }),
    );
    const outOfRange = await searchEpicrises(
      buildQuery({ pageSize: 2, page: 9 }),
    );

    expect(secondPage.items.map((item) => item.guestFullName)).toEqual([
      "José Ejemplo",
    ]);
    expect(secondPage.pageCount).toBe(2);
    expect(outOfRange.page).toBe(2);
  });

  it("RF-TAB-01: lee el filtro de estado en español de la dirección", () => {
    expect(parseEpicrisisListQuery({ estado: "firme" }).status).toBe("firm");
    expect(parseEpicrisisListQuery({ estado: "anulada" }).status).toBe(
      "annulled",
    );
    expect(parseEpicrisisListQuery({ estado: "otro" }).status).toBeNull();
  });
});
