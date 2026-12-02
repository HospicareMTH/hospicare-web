import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  completeAttachmentUploadAction,
  requestAttachmentUploadsAction,
} from "../actions";
import { UploadAttachmentsButton } from "./upload-attachments-button";

vi.mock("../actions", () => ({
  requestAttachmentUploadsAction: vi.fn(),
  completeAttachmentUploadAction: vi.fn(),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const INTERVIEW_ID = "00000000-0000-4000-8000-000000000001";
const STORAGE_URL = "https://almacenamiento.test/carga";

function buildFile(name: string, type: string, content = "contenido ficticio") {
  return new File([content], name, { type });
}

function openDialogAndChoose(files: File[]) {
  render(
    <UploadAttachmentsButton
      target={{ kind: "admissionInterview", id: INTERVIEW_ID }}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Subir adjuntos" }));
  const dialog = screen.getByRole("dialog", { name: "Subir adjuntos" });
  fireEvent.change(within(dialog).getByLabelText("Archivos"), {
    target: { files },
  });
  return dialog;
}

function prepareUploads(fileNames: string[]) {
  vi.mocked(requestAttachmentUploadsAction).mockResolvedValue({
    status: "success",
    uploads: fileNames.map((fileName, index) => ({
      uploadId: `00000000-0000-4000-8000-00000000010${index}`,
      fileName,
      contentType: "application/pdf",
      uploadUrl: `${STORAGE_URL}/${index}`,
    })),
  });
}

describe("UploadAttachmentsButton", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("RF-ADJ-01: muestra el problema de cada archivo y no deja subir", () => {
    const dialog = openDialogAndChoose([
      buildFile("estudio.pdf", "application/pdf"),
      buildFile("programa.exe", "application/octet-stream"),
    ]);

    expect(within(dialog).getByText("PDF · 1 KB")).toBeTruthy();
    expect(
      within(dialog).getByText(
        "No se puede subir este tipo de archivo. Elegí un PDF, una imagen JPG o PNG, o un archivo de Word o Excel.",
      ),
    ).toBeTruthy();
    expect(
      within(dialog)
        .getByRole("button", { name: "Subir" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });

  it("RF-ADJ-01: avisa cuando se eligen más archivos de un tipo que los permitidos", () => {
    const dialog = openDialogAndChoose([
      buildFile("nota-1.docx", ""),
      buildFile("nota-2.docx", ""),
      buildFile("planilla.xlsx", ""),
    ]);

    expect(
      within(dialog).getByText(
        "Elegiste 3 archivos de Word o Excel: se pueden subir hasta 2 por vez.",
      ),
    ).toBeTruthy();
  });

  it("SA-04: sube cada archivo con su enlace y confirma el registro", async () => {
    prepareUploads(["estudio.pdf"]);
    vi.mocked(completeAttachmentUploadAction).mockResolvedValue({
      status: "success",
    });
    const storageFetch = vi.fn().mockResolvedValue(new Response(null));
    vi.stubGlobal("fetch", storageFetch);
    const dialog = openDialogAndChoose([
      buildFile("estudio.pdf", "application/pdf"),
    ]);

    fireEvent.click(within(dialog).getByRole("button", { name: "Subir" }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Se subió 1 adjunto."),
    );
    expect(requestAttachmentUploadsAction).toHaveBeenCalledWith(
      { kind: "admissionInterview", id: INTERVIEW_ID },
      [
        {
          fileName: "estudio.pdf",
          contentType: "application/pdf",
          sizeBytes: 18,
        },
      ],
    );
    expect(storageFetch).toHaveBeenCalledWith(
      `${STORAGE_URL}/0`,
      expect.objectContaining({
        method: "PUT",
        headers: { "Content-Type": "application/pdf" },
      }),
    );
  });

  it("RF-ADJ-01: nombra el archivo que no se pudo subir y cuenta los que sí", async () => {
    prepareUploads(["primero.pdf", "segundo.pdf"]);
    vi.mocked(completeAttachmentUploadAction).mockResolvedValue({
      status: "success",
    });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(null))
        .mockResolvedValueOnce(new Response(null, { status: 403 })),
    );
    const dialog = openDialogAndChoose([
      buildFile("primero.pdf", "application/pdf"),
      buildFile("segundo.pdf", "application/pdf"),
    ]);

    fireEvent.click(within(dialog).getByRole("button", { name: "Subir" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Se subió 1 de 2 adjuntos. No se pudo subir: segundo.pdf. Volvé a intentarlo con ese archivo.",
      ),
    );
  });

  it("RN-05: muestra el rechazo del servidor y no sube nada", async () => {
    vi.mocked(requestAttachmentUploadsAction).mockResolvedValue({
      status: "rejected",
      message:
        "El huésped de esta entrevista tiene una epicrisis activa: sus adjuntos ya no se pueden cambiar.",
    });
    const storageFetch = vi.fn();
    vi.stubGlobal("fetch", storageFetch);
    const dialog = openDialogAndChoose([
      buildFile("estudio.pdf", "application/pdf"),
    ]);

    fireEvent.click(within(dialog).getByRole("button", { name: "Subir" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "El huésped de esta entrevista tiene una epicrisis activa: sus adjuntos ya no se pueden cambiar.",
      ),
    );
    expect(storageFetch).not.toHaveBeenCalled();
  });
});
