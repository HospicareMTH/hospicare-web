import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ActionResult } from "@/platform/operation-result";

import { updateMedicalOrderTemplateAction } from "../actions";
import { MedicalOrderTemplateForm } from "./medical-order-template-form";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock("../actions", () => ({
  updateMedicalOrderTemplateAction:
    vi.fn<
      (version: string, input: { template: string }) => Promise<ActionResult>
    >(),
}));

const VERSION = "2026-12-03T12:00:00.000Z";
const TEMPLATE = "GENERALES:\n1. Indicación ficticia.";
const CHANGED_MEANWHILE =
  "Otra persona cambió la plantilla mientras la editabas, así que tus cambios no se guardaron. Actualizá la pantalla para ver la versión actual.";

const saveAction = vi.mocked(updateMedicalOrderTemplateAction);

function renderForm(template = TEMPLATE, canUpdate = true) {
  render(
    <MedicalOrderTemplateForm
      template={template}
      version={VERSION}
      canUpdate={canUpdate}
    />,
  );
}

function templateField() {
  return screen.getByRole("textbox", { name: "Texto de la plantilla" });
}

describe("MedicalOrderTemplateForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("RF-CFG-06: muestra la plantilla vigente y cuántos caracteres usa", () => {
    renderForm();

    expect(templateField()).toHaveValue(TEMPLATE);
    expect(templateField()).toHaveAttribute("maxlength", "10000");
    expect(screen.getByText("34 de 10.000 caracteres")).toBeInTheDocument();

    fireEvent.change(templateField(), { target: { value: "a".repeat(1234) } });

    expect(screen.getByText("1.234 de 10.000 caracteres")).toBeInTheDocument();
  });

  it("RF-CFG-06: guarda el texto con la versión que se abrió y lo confirma", async () => {
    saveAction.mockResolvedValue({ status: "success" });
    renderForm();

    fireEvent.change(templateField(), {
      target: { value: "Plantilla nueva." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar plantilla" }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Guardaste la plantilla de indicaciones.",
      ),
    );
    expect(saveAction).toHaveBeenCalledWith(VERSION, {
      template: "Plantilla nueva.",
    });
  });

  it("RF-CFG-06: si el servidor rechaza el texto, avisa junto al campo y conserva lo escrito", async () => {
    saveAction.mockResolvedValue({
      status: "invalid",
      fieldErrors: {
        template: ["La plantilla puede tener hasta 10.000 caracteres."],
      },
    });
    renderForm();

    fireEvent.change(templateField(), { target: { value: "Texto escrito." } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar plantilla" }));

    expect(
      await screen.findByText(
        "La plantilla puede tener hasta 10.000 caracteres.",
      ),
    ).toBeInTheDocument();
    expect(templateField()).toHaveValue("Texto escrito.");
    expect(templateField()).toHaveAttribute("aria-invalid", "true");
  });

  it("RF-CFG-06: si otra persona la cambió mientras tanto, avisa y conserva lo escrito", async () => {
    saveAction.mockResolvedValue({
      status: "rejected",
      message: CHANGED_MEANWHILE,
    });
    renderForm();

    fireEvent.change(templateField(), { target: { value: "Texto escrito." } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar plantilla" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(CHANGED_MEANWHILE),
    );
    expect(templateField()).toHaveValue("Texto escrito.");
  });

  it("RF-ROL-09: sin permiso de modificar muestra la plantilla sin formulario", () => {
    renderForm(TEMPLATE, false);

    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(
      screen.getByRole("region", { name: "Texto de la plantilla" }),
    ).toHaveTextContent("GENERALES: 1. Indicación ficticia.");
  });

  it("RF-CFG-06: una plantilla vacía se muestra como Sin cargar", () => {
    renderForm("", false);

    expect(
      screen.getByRole("region", { name: "Texto de la plantilla" }),
    ).toHaveTextContent("Sin cargar");
  });
});
