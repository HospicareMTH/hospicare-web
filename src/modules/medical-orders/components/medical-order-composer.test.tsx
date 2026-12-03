import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { registerMedicalOrderAction } from "../actions";
import { MedicalOrderComposer } from "./medical-order-composer";

vi.mock("../actions", () => ({ registerMedicalOrderAction: vi.fn() }));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const GUEST_ID = "00000000-0000-4000-8000-000000000001";
const TEMPLATE = "GENERALES:\n1. Indicación ficticia de plantilla.";
const ORDER_TEXT = `${TEMPLATE}\n2. Control ficticio para este huésped.`;

function renderComposer() {
  render(
    <MedicalOrderComposer
      guestId={GUEST_ID}
      signature="Medicina paliativa"
      template={TEMPLATE}
    />,
  );
}

function openForm() {
  fireEvent.click(screen.getByRole("button", { name: "Nueva indicación" }));
}

function orderField() {
  return screen.getByRole("textbox", { name: "Nueva indicación" });
}

describe("MedicalOrderComposer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("RF-IND-02, RF-CFG-06: al abrirse, el texto empieza con la plantilla vigente", () => {
    renderComposer();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

    openForm();

    expect(orderField()).toHaveValue(TEMPLATE);
  });

  it("RF-IND-03: muestra la firma antes de guardar", () => {
    renderComposer();
    openForm();

    expect(screen.getByText(/^Se firma como/)).toHaveTextContent(
      "Se firma como Medicina paliativa.",
    );
  });

  it("RF-IND-07: si el texto es rechazado, conserva lo escrito y avisa junto al campo", async () => {
    vi.mocked(registerMedicalOrderAction).mockResolvedValue({
      status: "invalid",
      fieldErrors: {
        text: ["La indicación debe tener al menos 10 caracteres."],
      },
    });
    renderComposer();
    openForm();

    fireEvent.change(orderField(), { target: { value: "Corta" } });
    fireEvent.click(
      screen.getByRole("button", { name: "Registrar indicación" }),
    );

    expect(
      await screen.findByText(
        "La indicación debe tener al menos 10 caracteres.",
      ),
    ).toBeInTheDocument();
    expect(orderField()).toHaveValue("Corta");
  });

  it("RF-IND-02: al registrar informa y cierra el formulario", async () => {
    vi.mocked(registerMedicalOrderAction).mockResolvedValue({
      status: "success",
    });
    renderComposer();
    openForm();

    fireEvent.change(orderField(), { target: { value: ORDER_TEXT } });
    fireEvent.click(
      screen.getByRole("button", { name: "Registrar indicación" }),
    );

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith("Indicación registrada.");
    });
    expect(registerMedicalOrderAction).toHaveBeenCalledWith(GUEST_ID, {
      text: ORDER_TEXT,
    });
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Nueva indicación" }),
    ).toBeInTheDocument();
  });

  it("al cancelar cierra el formulario sin registrar", () => {
    renderComposer();
    openForm();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(registerMedicalOrderAction).not.toHaveBeenCalled();
  });
});
