import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  buildEmptyPhysicalEvaluation,
  mapPhysicalEvaluationCatalogFields,
} from "../schemas";
import type { PhysicalEvaluationView } from "../service";
import { PhysicalEvaluationDetail } from "./physical-evaluation-detail";

const CREATED_AT = new Date("2026-11-12T13:00:00Z");

const PHYSICAL_EVALUATION: PhysicalEvaluationView = {
  id: "00000000-0000-4000-8000-000000000001",
  version: CREATED_AT.toISOString(),
  input: {
    ...buildEmptyPhysicalEvaluation("2026-11-12"),
    painScore: 0,
    carePlan: "Plan ficticio.",
  },
  savedSelections: mapPhysicalEvaluationCatalogFields(() => []),
  optionLabels: mapPhysicalEvaluationCatalogFields(() => []),
  createdAt: CREATED_AT,
  createdByName: "Ana Prueba",
  updatedAt: CREATED_AT,
  updatedByName: "Ana Prueba",
};

describe("PhysicalEvaluationDetail", () => {
  it("RF-FIS-02: muestra la ESAS y la evaluación de ingreso de enfermería como partes, con los bloques dentro de enfermería", () => {
    render(<PhysicalEvaluationDetail evaluation={PHYSICAL_EVALUATION} />);

    expect(
      screen
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual([
      "Escala de síntomas (ESAS)",
      "Evaluación de ingreso de enfermería",
    ]);
    const nursing = screen.getByRole("region", {
      name: "Evaluación de ingreso de enfermería",
    });
    expect(
      within(nursing)
        .getAllByRole("heading", { level: 4 })
        .map((heading) => heading.textContent),
    ).toEqual([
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
    expect(
      within(within(nursing).getByRole("region", { name: "Otros" })).getByText(
        "Plan ficticio.",
      ),
    ).toBeInTheDocument();
  });

  it("RF-FIS-02: los puntajes de la ESAS quedan en su propia parte", () => {
    render(<PhysicalEvaluationDetail evaluation={PHYSICAL_EVALUATION} />);

    const esas = screen.getByRole("region", {
      name: "Escala de síntomas (ESAS)",
    });
    expect(within(esas).getByText("Dolor", { selector: "dt" })).toBeVisible();
    expect(within(esas).queryAllByRole("heading", { level: 4 })).toEqual([]);
  });
});
