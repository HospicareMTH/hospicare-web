import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ActionResult } from "@/platform/operation-result";

import type { EditWindow, EditWindowInput } from "../schemas";
import { EditWindowForm } from "./edit-window-form";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const TWENTY_FOUR_HOURS = {
  mode: "duration",
  amount: 24,
  unit: "hours",
} as const;

function chooseMode(label: string) {
  fireEvent.click(
    within(
      screen.getByRole("radiogroup", { name: "Ventana de edición" }),
    ).getByRole("radio", { name: label }),
  );
}

const saveAction = vi.fn<(input: EditWindowInput) => Promise<ActionResult>>();

function renderForm(editWindow: EditWindow, canUpdate = true) {
  render(
    <EditWindowForm
      idPrefix="epicrisis-edit-window"
      formLabel="Cambiar la ventana de edición de epicrisis"
      saveAction={saveAction}
      editWindow={editWindow}
      canUpdate={canUpdate}
    />,
  );
}

describe("EditWindowForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("RF-CFG-01, RF-CFG-02: muestra la ventana vigente y oculta la cantidad con bloqueo inmediato", () => {
    renderForm(TWENTY_FOUR_HOURS);

    expect(screen.getByRole("textbox", { name: "Cantidad" })).toHaveValue("24");

    chooseMode("Bloqueo inmediato");

    expect(screen.queryByRole("textbox", { name: "Cantidad" })).toBeNull();
  });

  it("RF-CFG-01, RF-CFG-02: guarda la ventana y avisa", async () => {
    saveAction.mockResolvedValue({
      status: "success",
    });
    renderForm(TWENTY_FOUR_HOURS);

    chooseMode("Bloqueo inmediato");
    fireEvent.click(screen.getByRole("button", { name: "Guardar ventana" }));

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(
        "Guardaste la ventana de edición.",
      );
    });
    expect(saveAction).toHaveBeenCalledWith({
      mode: "immediate",
      amount: "24",
      unit: "hours",
    });
  });

  it("RF-CFG-01, RF-CFG-02: muestra el error de la cantidad junto al campo", async () => {
    saveAction.mockResolvedValue({
      status: "invalid",
      fieldErrors: { amount: ["La ventana no puede superar los 30 días."] },
    });
    renderForm(TWENTY_FOUR_HOURS);

    fireEvent.change(screen.getByRole("textbox", { name: "Cantidad" }), {
      target: { value: "800" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar ventana" }));

    expect(
      await screen.findByText("La ventana no puede superar los 30 días."),
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Cantidad" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("RF-ROL-09: sin permiso de modificar muestra la ventana sin formulario", () => {
    renderForm({ mode: "immediate" }, false);

    expect(screen.getByText("Bloqueo inmediato")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Guardar ventana" }),
    ).toBeNull();
  });
});
