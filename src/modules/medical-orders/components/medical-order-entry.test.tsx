import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  MedicalOrderEntry,
  type MedicalOrderEntryData,
} from "./medical-order-entry";

const MEDICAL_ORDER: MedicalOrderEntryData = {
  id: "00000000-0000-4000-8000-000000000001",
  text: "GENERALES:\n1. Indicación ficticia.",
  timeLabel: "20/11/2026 09:30",
  timeIso: "2026-11-20T12:30:00.000Z",
  authorLabel: "Ana Prueba",
  signature: "Medicina paliativa",
  isLocked: false,
  clarifications: [],
};

const CLAMPED_HEIGHT = 200;
const FULL_HEIGHT = 600;

function simulateTextHeight(scrollHeight: number) {
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(
    scrollHeight,
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(
    CLAMPED_HEIGHT,
  );
}

function renderEntry(overrides: Partial<MedicalOrderEntryData> = {}) {
  render(
    <ol>
      <MedicalOrderEntry medicalOrder={{ ...MEDICAL_ORDER, ...overrides }} />
    </ol>,
  );
}

describe("MedicalOrderEntry", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("RF-IND-01, RN-08: muestra cuándo se registró, quién y con qué firma", () => {
    renderEntry();

    expect(screen.getByRole("listitem")).toHaveTextContent(
      "20/11/2026 09:30 · Ana Prueba · Medicina paliativa",
    );
    expect(screen.queryByText("Bloqueada")).not.toBeInTheDocument();
  });

  it("RF-IND-04: fuera de la ventana se marca como bloqueada", () => {
    renderEntry({ isLocked: true });

    expect(screen.getByText("Bloqueada")).toBeInTheDocument();
  });

  it("RF-IND-01: una indicación corta se ve entera, sin botón para desplegar", () => {
    simulateTextHeight(CLAMPED_HEIGHT);
    renderEntry();

    expect(
      screen.queryByRole("button", { name: "Mostrar completa" }),
    ).not.toBeInTheDocument();
  });

  it("RF-IND-01: una indicación larga se despliega y se vuelve a recortar", () => {
    simulateTextHeight(FULL_HEIGHT);
    renderEntry();
    const text = screen.getByText(/Indicación ficticia/);
    expect(text).toHaveAttribute("data-state", "closed");

    fireEvent.click(screen.getByRole("button", { name: "Mostrar completa" }));

    expect(text).toHaveAttribute("data-state", "open");
    const collapseButton = screen.getByRole("button", {
      name: "Mostrar menos",
    });
    expect(collapseButton).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(collapseButton);

    expect(text).toHaveAttribute("data-state", "closed");
  });

  it("RF-IND-01: muestra las notas aclaratorias con su firma", () => {
    renderEntry({
      clarifications: [
        {
          id: "00000000-0000-4000-8000-000000000002",
          text: "Nota ficticia sobre la indicación.",
          timeLabel: "20/11/2026 15:00",
          timeIso: "2026-11-20T18:00:00.000Z",
          authorLabel: "Bruno Prueba",
          signature: "Enfermería",
        },
      ],
    });

    expect(
      screen.getByText(/Nota aclaratoria ·/).closest("li"),
    ).toHaveTextContent(
      "Nota aclaratoria · 20/11/2026 15:00 · Bruno Prueba · EnfermeríaNota ficticia sobre la indicación.",
    );
  });
});
