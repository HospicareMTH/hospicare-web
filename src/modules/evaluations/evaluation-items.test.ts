import { describe, expect, it } from "vitest";

import {
  buildCamEvaluationItems,
  buildCamSummaryItems,
  buildEvaluationRecordItems,
  buildPhysicalEvaluationLeadItems,
  buildPhysicalEvaluationParts,
  buildPhysicalSummaryItems,
} from "./evaluation-items";
import {
  buildEmptyCamEvaluation,
  buildEmptyPhysicalEvaluation,
  mapPhysicalEvaluationCatalogFields,
} from "./schemas";
import type { CamEvaluationView, PhysicalEvaluationView } from "./service";

const CREATED_AT = new Date("2026-11-12T13:00:00Z");
const EVALUATION_DATE = "2026-11-12";

const CAM_EVALUATION: CamEvaluationView = {
  version: CREATED_AT.toISOString(),
  input: {
    ...buildEmptyCamEvaluation(EVALUATION_DATE),
    acuteOnset: true,
    inattention: false,
    observations: "Observación ficticia.",
  },
  isDeliriumLikely: false,
  stoppedAtCriterion: null,
  createdAt: CREATED_AT,
  createdByName: "Ana Prueba",
  updatedAt: CREATED_AT,
  updatedByName: "Ana Prueba",
};

const PHYSICAL_EVALUATION: PhysicalEvaluationView = {
  id: "00000000-0000-4000-8000-000000000001",
  version: CREATED_AT.toISOString(),
  input: { ...buildEmptyPhysicalEvaluation(EVALUATION_DATE), painScore: 0 },
  savedSelections: mapPhysicalEvaluationCatalogFields(() => []),
  optionLabels: mapPhysicalEvaluationCatalogFields(() => []),
  createdAt: CREATED_AT,
  createdByName: "Ana Prueba",
  updatedAt: CREATED_AT,
  updatedByName: null,
};

describe("RF-DOC-03: armado compartido de las evaluaciones", () => {
  it("RF-DOC-03: la CAM lleva el resultado, la fecha, los 4 criterios y las observaciones", () => {
    const items = buildCamEvaluationItems(CAM_EVALUATION, "Resultado ficticio");

    expect(items).toEqual([
      { label: "Resultado", value: "Resultado ficticio" },
      { label: "Fecha de la evaluación", value: "12/11/2026" },
      { label: "Comienzo agudo", value: "Sí" },
      { label: expect.any(String), value: "No" },
      { label: expect.any(String), value: "No evaluado" },
      { label: expect.any(String), value: "No evaluado" },
      {
        label: "Observaciones",
        value: "Observación ficticia.",
        isWide: true,
      },
    ]);
  });

  it("RF-FIS-02: la evaluación física arranca con su fecha y se divide en la ESAS y la evaluación de ingreso de enfermería", () => {
    expect(buildPhysicalEvaluationLeadItems(PHYSICAL_EVALUATION)).toEqual([
      { label: "Fecha de la evaluación", value: "12/11/2026" },
    ]);
    const [esas, nursing] = buildPhysicalEvaluationParts(PHYSICAL_EVALUATION);

    expect(esas?.title).toBe("Escala de síntomas (ESAS)");
    expect(esas?.items).toHaveLength(10);
    expect(esas?.blocks).toEqual([]);
    expect(nursing?.title).toBe("Evaluación de ingreso de enfermería");
    expect(nursing?.items).toEqual([]);
    expect(nursing?.blocks.map(({ title }) => title)).toEqual([
      "Signos vitales",
      "Dolor",
      "Movilidad",
      "Cuidado personal",
      "Alimentación",
      "Eliminación",
      "Respiratorio",
      "Piel",
      "Otros",
    ]);
  });

  it("RF-FIS-02: piel y plan de cuidados quedan dentro de la evaluación de ingreso de enfermería", () => {
    const [, nursing] = buildPhysicalEvaluationParts({
      ...PHYSICAL_EVALUATION,
      input: { ...PHYSICAL_EVALUATION.input, carePlan: "Plan ficticio." },
    });
    const nursingLabels = nursing?.blocks.flatMap(({ items }) =>
      items.map(({ label }) => label),
    );

    expect(nursingLabels).toContain("Úlceras por presión");
    expect(nursingLabels).toContain("Plan de cuidados");
  });

  it("RF-DOC-03: sin dolor en la ESAS, Dolor lo avisa en lugar de mostrar campos vacíos", () => {
    const findPainBlock = (evaluation: PhysicalEvaluationView) =>
      buildPhysicalEvaluationParts(evaluation)
        .flatMap(({ blocks }) => blocks)
        .find(({ id }) => id === "pain");
    const withoutPain = findPainBlock(PHYSICAL_EVALUATION);
    const withPain = findPainBlock({
      ...PHYSICAL_EVALUATION,
      input: {
        ...PHYSICAL_EVALUATION.input,
        painScore: 6,
        painLocation: "Lumbar",
      },
    });

    expect(withoutPain).toMatchObject({
      items: [],
      notice: "Sin dolor en la ESAS.",
    });
    expect(withPain?.notice).toBeNull();
    expect(withPain?.items).toContainEqual({
      label: "Localización",
      value: "Lumbar",
    });
  });

  it("RF-DOC-03: el resumen de ingreso de la CAM lleva su fecha y su resultado", () => {
    expect(
      buildCamSummaryItems(CAM_EVALUATION, "Sin delirium probable"),
    ).toEqual([
      { label: "Fecha de la evaluación", value: "12/11/2026" },
      { label: "Resultado", value: "Sin delirium probable" },
    ]);
  });

  it("RF-DOC-03: el resumen de ingreso de la evaluación física lleva el ECOG y los 10 puntajes de la ESAS", () => {
    const items = buildPhysicalSummaryItems({
      ...PHYSICAL_EVALUATION,
      input: { ...PHYSICAL_EVALUATION.input, painScore: 6 },
      optionLabels: {
        ...PHYSICAL_EVALUATION.optionLabels,
        ecogScoreOptionId: ["ECOG ficticio"],
      },
    });

    expect(items).toHaveLength(11);
    expect(items[0]).toEqual({ label: "ECOG", value: "ECOG ficticio" });
    expect(items[1]).toEqual({ label: "Dolor", value: "6 (Bastante)" });
  });

  it("RF-DOC-03: los datos de registro suman la última modificación solo si la hubo", () => {
    expect(buildEvaluationRecordItems(PHYSICAL_EVALUATION)).toEqual([
      { label: "Creada", value: "12/11/2026 10:00 por Ana Prueba" },
    ]);
    expect(
      buildEvaluationRecordItems({
        ...PHYSICAL_EVALUATION,
        updatedAt: new Date("2026-11-13T13:00:00Z"),
      }),
    ).toEqual([
      { label: "Creada", value: "12/11/2026 10:00 por Ana Prueba" },
      {
        label: "Última modificación",
        value: "13/11/2026 10:00 por una persona que ya no tiene cuenta",
      },
    ]);
  });
});
