import { act, fireEvent, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AfterSaveTasksProvider,
  useAfterSaveTasks,
} from "@/components/shared/after-save-tasks";

import {
  completeAttachmentUploadAction,
  removeAttachmentAction,
  requestAttachmentUploadsAction,
} from "../actions";
import type { AttachmentTargetKind } from "../schemas";
import type { AttachmentView } from "../service";
import { AttachmentsEditor } from "./attachments-editor";

vi.mock("../actions", () => ({
  requestAttachmentUploadsAction: vi.fn(),
  completeAttachmentUploadAction: vi.fn(),
  removeAttachmentAction: vi.fn(),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const RECORD_ID = "00000000-0000-4000-8000-000000000001";
const STORAGE_URL = "https://almacenamiento.test/carga";

const SAVED_ATTACHMENT: AttachmentView = {
  id: "00000000-0000-4000-8000-000000000201",
  fileName: "informe-previo.pdf",
  typeLabel: "PDF",
  sizeLabel: "1 KB",
  uploadedByName: "Ana Prueba",
  uploadedAt: new Date("2026-11-20T13:00:00Z"),
};

type AfterSaveTasks = ReturnType<typeof useAfterSaveTasks>;

function buildFile(name: string, type: string) {
  return new File(["contenido ficticio"], name, { type });
}

function renderEditor({
  targetKind = "admissionInterview",
  attachments = [],
  canRemove = false,
}: {
  targetKind?: AttachmentTargetKind;
  attachments?: AttachmentView[];
  canRemove?: boolean;
} = {}) {
  const tasks: { current: AfterSaveTasks | null } = { current: null };
  function Harness() {
    const afterSaveTasks = useAfterSaveTasks();
    tasks.current = afterSaveTasks;
    return (
      <AfterSaveTasksProvider register={afterSaveTasks.register}>
        <AttachmentsEditor
          targetKind={targetKind}
          attachments={attachments}
          canUpload
          canRemove={canRemove}
        />
      </AfterSaveTasksProvider>
    );
  }
  render(<Harness />);
  return {
    hasProblems: () => tasks.current?.hasProblems,
    runAfterSave: () =>
      act(async () => {
        await tasks.current?.runAll(RECORD_ID);
      }),
  };
}

function chooseFiles(files: File[]) {
  fireEvent.change(screen.getByLabelText("Agregar archivos"), {
    target: { files },
  });
}

describe("AttachmentsEditor", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("RF-ADJ-01: un archivo que no cumple las reglas impide guardar", () => {
    const editor = renderEditor();

    chooseFiles([buildFile("programa.exe", "application/octet-stream")]);

    expect(editor.hasProblems()).toBe(true);
    expect(requestAttachmentUploadsAction).not.toHaveBeenCalled();
  });

  it("RF-ADJ-01: quitar el archivo inválido vuelve a dejar guardar", () => {
    const editor = renderEditor();
    chooseFiles([buildFile("programa.exe", "application/octet-stream")]);

    fireEvent.click(
      screen.getByRole("button", { name: "Quitar programa.exe" }),
    );

    expect(editor.hasProblems()).toBe(false);
  });

  it("RF-ADJ-01: los archivos se suben recién después de guardar, a la entrevista guardada", async () => {
    vi.mocked(requestAttachmentUploadsAction).mockResolvedValue({
      status: "success",
      uploads: [
        {
          uploadId: "00000000-0000-4000-8000-000000000101",
          fileName: "estudio.pdf",
          contentType: "application/pdf",
          uploadUrl: `${STORAGE_URL}/0`,
        },
      ],
    });
    vi.mocked(completeAttachmentUploadAction).mockResolvedValue({
      status: "success",
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null)));
    const editor = renderEditor();
    chooseFiles([buildFile("estudio.pdf", "application/pdf")]);

    expect(requestAttachmentUploadsAction).not.toHaveBeenCalled();
    await editor.runAfterSave();

    expect(requestAttachmentUploadsAction).toHaveBeenCalledWith(
      { kind: "admissionInterview", id: RECORD_ID },
      [
        {
          fileName: "estudio.pdf",
          contentType: "application/pdf",
          sizeBytes: 18,
        },
      ],
    );
    expect(toast.success).toHaveBeenCalledWith("Se subió 1 adjunto.");
  });

  it("RF-ADJ-01: el aviso nombra los archivos que no se pudieron subir", async () => {
    vi.mocked(requestAttachmentUploadsAction).mockResolvedValue({
      status: "success",
      uploads: ["estudio.pdf", "placa.png"].map((fileName, index) => ({
        uploadId: `00000000-0000-4000-8000-00000000010${index}`,
        fileName,
        contentType: "application/pdf",
        uploadUrl: `${STORAGE_URL}/${index}`,
      })),
    });
    vi.mocked(completeAttachmentUploadAction).mockResolvedValue({
      status: "success",
    });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(null))
        .mockResolvedValueOnce(new Response(null, { status: 500 })),
    );
    const editor = renderEditor();
    chooseFiles([
      buildFile("estudio.pdf", "application/pdf"),
      buildFile("placa.png", "image/png"),
    ]);

    await editor.runAfterSave();

    expect(toast.error).toHaveBeenCalledWith(
      "Se subió 1 de 2 adjuntos. No se pudo subir: placa.png. Volvé a intentarlo con ese archivo.",
    );
  });

  it("RF-ADJ-03: eliminar solo marca el adjunto y se aplica después de guardar", async () => {
    vi.mocked(removeAttachmentAction).mockResolvedValue({ status: "success" });
    const editor = renderEditor({
      attachments: [SAVED_ATTACHMENT],
      canRemove: true,
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Eliminar informe-previo.pdf" }),
    );

    expect(screen.getByText("Se elimina al guardar")).toBeTruthy();
    expect(removeAttachmentAction).not.toHaveBeenCalled();
    await editor.runAfterSave();

    expect(removeAttachmentAction).toHaveBeenCalledWith(SAVED_ATTACHMENT.id);
    expect(toast.success).toHaveBeenCalledWith(
      "Se eliminó informe-previo.pdf.",
    );
  });

  it("RF-ADJ-03: deshacer la marca conserva el adjunto", async () => {
    const editor = renderEditor({
      attachments: [SAVED_ATTACHMENT],
      canRemove: true,
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Eliminar informe-previo.pdf" }),
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Deshacer la eliminación de informe-previo.pdf",
      }),
    );
    await editor.runAfterSave();

    expect(screen.queryByText("Se elimina al guardar")).toBeNull();
    expect(removeAttachmentAction).not.toHaveBeenCalled();
  });

  it("RF-ADJ-03: el aviso nombra el adjunto que no se pudo eliminar", async () => {
    vi.mocked(removeAttachmentAction).mockResolvedValue({
      status: "rejected",
      message: "Motivo ficticio del rechazo.",
    });
    const editor = renderEditor({
      attachments: [SAVED_ATTACHMENT],
      canRemove: true,
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Eliminar informe-previo.pdf" }),
    );

    await editor.runAfterSave();

    expect(toast.error).toHaveBeenCalledWith(
      "No se pudo eliminar: informe-previo.pdf. Volvé a editar la entrevista para intentarlo de nuevo.",
    );
  });

  it("RF-ADJ-01, RF-ADJ-03: en la evaluación física avisa que se sube al guardarla y sube a la evaluación guardada", async () => {
    vi.mocked(removeAttachmentAction).mockResolvedValue({
      status: "rejected",
      message: "Motivo ficticio del rechazo.",
    });
    vi.mocked(requestAttachmentUploadsAction).mockResolvedValue({
      status: "rejected",
      message: "Motivo ficticio del rechazo.",
    });
    const editor = renderEditor({
      targetKind: "physicalEvaluation",
      attachments: [SAVED_ATTACHMENT],
      canRemove: true,
    });
    expect(
      screen.getByText("Se suben al guardar la evaluación."),
    ).toBeInTheDocument();
    chooseFiles([buildFile("estudio.pdf", "application/pdf")]);
    fireEvent.click(
      screen.getByRole("button", { name: "Eliminar informe-previo.pdf" }),
    );

    await editor.runAfterSave();

    expect(requestAttachmentUploadsAction).toHaveBeenCalledWith(
      { kind: "physicalEvaluation", id: RECORD_ID },
      expect.anything(),
    );
    expect(toast.error).toHaveBeenCalledWith(
      "No se pudo eliminar: informe-previo.pdf. Volvé a modificar la evaluación para intentarlo de nuevo.",
    );
  });
});
