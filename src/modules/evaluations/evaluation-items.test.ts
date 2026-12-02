import { describe, expect, it } from "vitest";

import {
  buildCamEvaluationItems,
  buildEvaluationRecordItems,
  buildPhysicalEvaluationBlocks,
  buildPhysicalEvaluationLeadItems,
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

  it("RF-DOC-03: la evaluación física arranca con su fecha y sigue los bloques de la pantalla", () => {
    expect(buildPhysicalEvaluationLeadItems(PHYSICAL_EVALUATION)).toEqual([
      { label: "Fecha de la evaluación", value: "12/11/2026" },
    ]);
    expect(
      buildPhysicalEvaluationBlocks(PHYSICAL_EVALUATION).map(
        ({ title }) => title,
      ),
    ).toEqual([
      "Escala de síntomas (ESAS)",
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

  it("RF-DOC-03: sin dolor en la ESAS, Dolor lo avisa en lugar de mostrar campos vacíos", () => {
    const withoutPain = buildPhysicalEvaluationBlocks(PHYSICAL_EVALUATION).find(
      ({ id }) => id === "pain",
    );
    const withPain = buildPhysicalEvaluationBlocks({
      ...PHYSICAL_EVALUATION,
      input: {
        ...PHYSICAL_EVALUATION.input,
        painScore: 6,
        painLocation: "Lumbar",
      },
    }).find(({ id }) => id === "pain");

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
