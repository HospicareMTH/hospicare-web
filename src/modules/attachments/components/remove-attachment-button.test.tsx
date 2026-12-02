import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { removeAttachmentAction } from "../actions";
import { RemoveAttachmentButton } from "./remove-attachment-button";

vi.mock("../actions", () => ({ removeAttachmentAction: vi.fn() }));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const ATTACHMENT_ID = "00000000-0000-4000-8000-000000000001";
const REMOVAL_DESCRIPTION =
  "Deja de verse en esta entrevista y no se puede recuperar desde la aplicación. El archivo se conserva guardado y la eliminación queda en el registro de actividad.";

function openConfirmation() {
  render(
    <RemoveAttachmentButton
      attachmentId={ATTACHMENT_ID}
      fileName="estudio.pdf"
      description={REMOVAL_DESCRIPTION}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Eliminar estudio.pdf" }));
  return screen.getByRole("alertdialog", { name: "¿Eliminar estudio.pdf?" });
}

describe("RemoveAttachmentButton", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("RF-ADJ-03: pide confirmación y avisa qué pasa con el archivo", () => {
    const dialog = openConfirmation();

    expect(within(dialog).getByText(REMOVAL_DESCRIPTION)).toBeTruthy();
    expect(removeAttachmentAction).not.toHaveBeenCalled();
  });

  it("RF-ADJ-03: elimina el adjunto al confirmar", async () => {
    vi.mocked(removeAttachmentAction).mockResolvedValue({ status: "success" });
    const dialog = openConfirmation();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Eliminar adjunto" }),
    );

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Se eliminó estudio.pdf."),
    );
    expect(removeAttachmentAction).toHaveBeenCalledWith(ATTACHMENT_ID);
  });

  it("RN-05: muestra el rechazo del servidor", async () => {
    vi.mocked(removeAttachmentAction).mockResolvedValue({
      status: "rejected",
      message:
        "El huésped de esta entrevista tiene una epicrisis activa: sus adjuntos ya no se pueden cambiar.",
    });
    const dialog = openConfirmation();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Eliminar adjunto" }),
    );

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "El huésped de esta entrevista tiene una epicrisis activa: sus adjuntos ya no se pueden cambiar.",
      ),
    );
  });
});
