import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CatalogPicker, type CatalogChoice } from "./catalog-picker";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const RELIGION: CatalogChoice = {
  slug: "religion",
  label: "Religión",
  group: "admissions",
};

const SYMPTOMS: CatalogChoice = {
  slug: "sintomas-no-controlados",
  label: "Síntomas no controlados",
  group: "guests",
};

describe("RNF-27: grupos de catálogos con el color de su sección", () => {
  it("RNF-27: Admisiones va en verde e Internaciones en ocre", () => {
    render(
      <CatalogPicker
        catalogs={[RELIGION, SYMPTOMS]}
        currentCatalog={RELIGION}
      />,
    );

    expect(screen.getByRole("link", { name: "Admisiones" })).toHaveAttribute(
      "data-section-scope",
      "green",
    );
    expect(screen.getByRole("link", { name: "Internaciones" })).toHaveAttribute(
      "data-section-scope",
      "ochre",
    );
  });

  it("RNF-27: el grupo actual se marca como la página en curso", () => {
    render(
      <CatalogPicker
        catalogs={[RELIGION, SYMPTOMS]}
        currentCatalog={SYMPTOMS}
      />,
    );

    expect(screen.getByRole("link", { name: "Internaciones" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      screen.getByRole("link", { name: "Admisiones" }),
    ).not.toHaveAttribute("aria-current");
  });
});
