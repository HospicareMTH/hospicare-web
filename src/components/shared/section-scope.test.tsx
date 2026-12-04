import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

import { InheritedSectionScope, SectionScope } from "./section-scope";

function ScopedDialog() {
  return (
    <Dialog open>
      <DialogContent>
        <InheritedSectionScope>
          <DialogTitle>Editar opción</DialogTitle>
        </InheritedSectionScope>
      </DialogContent>
    </Dialog>
  );
}

describe("RNF-27: color de sección por bloque", () => {
  it("RNF-27: el bloque lleva el color de su sección", () => {
    render(
      <SectionScope color="green">
        <p>Religión</p>
      </SectionScope>,
    );

    expect(screen.getByText("Religión").parentElement).toHaveAttribute(
      "data-section-scope",
      "green",
    );
  });

  it("RNF-27: una ventana abierta desde el bloque repite su color", () => {
    render(
      <SectionScope color="plum">
        <ScopedDialog />
      </SectionScope>,
    );

    expect(
      screen.getByRole("heading", { name: "Editar opción" }).parentElement,
    ).toHaveAttribute("data-section-scope", "plum");
  });

  it("RNF-27: fuera de una sección con color no agrega color", () => {
    render(<ScopedDialog />);

    expect(
      screen.getByRole("heading", { name: "Editar opción" }).parentElement,
    ).not.toHaveAttribute("data-section-scope");
  });
});
