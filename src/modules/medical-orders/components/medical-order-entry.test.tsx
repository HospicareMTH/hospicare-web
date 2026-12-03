import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addMedicalOrderClarificationAction,
  annulMedicalOrderAction,
  updateMedicalOrderAction,
} from "../actions";
import {
  MedicalOrderEntry,
  type MedicalOrderEntryData,
} from "./medical-order-entry";

vi.mock("../actions", () => ({
  addMedicalOrderClarificationAction: vi.fn(),
  annulMedicalOrderAction: vi.fn(),
  updateMedicalOrderAction: vi.fn(),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const MEDICAL_ORDER: MedicalOrderEntryData = {
  id: "00000000-0000-4000-8000-000000000001",
  version: "2026-11-20T12:30:00.000Z",
  text: "GENERALES:\n1. Indicación ficticia.",
  timeLabel: "20/11/2026 09:30",
  timeIso: "2026-11-20T12:30:00.000Z",
  authorLabel: "Ana Prueba",
  signature: "Medicina paliativa",
  isLocked: false,
  pdfHref:
    "/huespedes/00000000-0000-4000-8000-000000000002/indicaciones/00000000-0000-4000-8000-000000000001/pdf",
  editableUntilLabel: "21/11/2026 09:30",
  modifiedAtLabel: null,
  clarifications: [],
  canEdit: true,
  canAnnul: true,
  clarificationSignature: "Medicina paliativa",
};
const CORRECTED_TEXT = "GENERALES:\n1. Indicación ficticia corregida.";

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
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("RF-IND-01, RN-08: muestra cuándo se registró, quién y con qué firma", () => {
    renderEntry();

    expect(screen.getByRole("listitem")).toHaveTextContent(
      "20/11/2026 09:30 · Ana Prueba · Medicina paliativa",
    );
  });

  it("RF-IND-04: al autor dentro de la ventana le muestra hasta cuándo puede corregirla", () => {
    renderEntry();

    expect(
      screen.getByText("Podés corregirla hasta el 21/11/2026 09:30."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Bloqueada")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anular" })).toBeInTheDocument();
  });

  it("CA-23: bloqueada, solo ofrece agregar una nota aclaratoria", () => {
    renderEntry({
      isLocked: true,
      editableUntilLabel: null,
      canEdit: false,
      canAnnul: false,
      modifiedAtLabel: "20/11/2026 10:00",
    });

    expect(screen.getByText("Bloqueada")).toBeInTheDocument();
    expect(
      screen.getByText("Modificada el 20/11/2026 10:00."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Anular" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Agregar nota aclaratoria" }),
    ).toBeInTheDocument();
  });

  it("CA-24: sin permisos de carga solo ofrece imprimir", () => {
    renderEntry({
      canEdit: false,
      canAnnul: false,
      clarificationSignature: null,
    });

    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(screen.getByRole("link", { name: "Imprimir" })).toBeInTheDocument();
  });

  it("RF-IND-08: imprimir abre el PDF de la indicación en otra pestaña", () => {
    renderEntry({ isLocked: true, canEdit: false, canAnnul: false });

    const printLink = screen.getByRole("link", { name: "Imprimir" });
    expect(printLink).toHaveAttribute("href", MEDICAL_ORDER.pdfHref);
    expect(printLink).toHaveAttribute("target", "_blank");
    expect(printLink).toHaveAttribute("rel", "noopener");
  });

  it("RF-IND-04: edita en el lugar con el texto completo y envía la versión", async () => {
    vi.mocked(updateMedicalOrderAction).mockResolvedValue({
      status: "success",
    });
    renderEntry();

    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    const field = screen.getByRole("textbox", { name: "Indicación" });
    expect(field).toHaveValue(MEDICAL_ORDER.text);
    fireEvent.change(field, { target: { value: CORRECTED_TEXT } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith("Guardaste los cambios.");
    });
    expect(updateMedicalOrderAction).toHaveBeenCalledWith(
      MEDICAL_ORDER.id,
      MEDICAL_ORDER.version,
      { text: CORRECTED_TEXT },
    );
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("RF-IND-07: si la corrección es rechazada, conserva lo escrito y avisa junto al campo", async () => {
    vi.mocked(updateMedicalOrderAction).mockResolvedValue({
      status: "invalid",
      fieldErrors: {
        text: ["La indicación debe tener al menos 10 caracteres."],
      },
    });
    renderEntry();

    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    const field = screen.getByRole("textbox", { name: "Indicación" });
    fireEvent.change(field, { target: { value: "Corta" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(
      await screen.findByText(
        "La indicación debe tener al menos 10 caracteres.",
      ),
    ).toBeInTheDocument();
    expect(field).toHaveValue("Corta");
  });

  it("RF-IND-05: la nota muestra la firma antes de guardar y se lista con su autor", async () => {
    vi.mocked(addMedicalOrderClarificationAction).mockResolvedValue({
      status: "success",
    });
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
      screen.getByText(/^Nota aclaratoria ·/).closest("p"),
    ).toHaveTextContent(
      "Nota aclaratoria · 20/11/2026 15:00 · Bruno Prueba · Enfermería",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Agregar nota aclaratoria" }),
    );
    expect(screen.getByText(/^Se firma como/)).toHaveTextContent(
      "Se firma como Medicina paliativa.",
    );
    fireEvent.change(
      screen.getByRole("textbox", { name: "Nota aclaratoria" }),
      { target: { value: "Se aclara el horario de control." } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Guardar nota" }));

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith("Nota aclaratoria agregada.");
    });
    expect(addMedicalOrderClarificationAction).toHaveBeenCalledWith(
      MEDICAL_ORDER.id,
      { text: "Se aclara el horario de control." },
    );
  });

  it("RF-IND-06: anular abre el diálogo con la fecha de la indicación", () => {
    renderEntry();

    fireEvent.click(screen.getByRole("button", { name: "Anular" }));

    expect(
      screen.getByRole("dialog", {
        name: "Anular la indicación del 20/11/2026 09:30",
      }),
    ).toHaveTextContent("Sale del historial");
    expect(annulMedicalOrderAction).not.toHaveBeenCalled();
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
});
