import { toast } from "sonner";

import {
  completeAttachmentUploadAction,
  requestAttachmentUploadsAction,
} from "../actions";
import {
  type AttachmentFile,
  type AttachmentTarget,
  findContentTypeByFileName,
  findFileProblem,
  findSelectionProblems,
  type SelectedFile,
} from "../schemas";
import type { PreparedUpload } from "../service";

export type ChosenFile = SelectedFile & { file: File; problem: string | null };

type UploadOutcome = "uploaded" | "failed" | "unconfirmed";

const UNEXPECTED_REQUEST_MESSAGE =
  "No se pudo preparar la carga. Volvé a intentarlo.";

export function toChosenFile(file: File): ChosenFile {
  const selected: SelectedFile = {
    fileName: file.name,
    contentType: findContentTypeByFileName(file.name),
    sizeBytes: file.size,
  };
  return { ...selected, file, problem: findFileProblem(selected) };
}

export function isUploadable(
  chosenFile: ChosenFile,
): chosenFile is ChosenFile & AttachmentFile {
  return chosenFile.problem === null && chosenFile.contentType !== null;
}

export function findChosenFilesProblems(
  chosenFiles: readonly ChosenFile[],
): string[] {
  return chosenFiles.length === 0 ? [] : findSelectionProblems(chosenFiles);
}

// RF-ADJ-01: se sube solo si todos los archivos elegidos cumplen las reglas.
export function canUploadChosenFiles(
  chosenFiles: readonly ChosenFile[],
): boolean {
  return (
    chosenFiles.length > 0 &&
    chosenFiles.every(isUploadable) &&
    findChosenFilesProblems(chosenFiles).length === 0
  );
}

function describeUploaded(uploadedCount: number, totalCount: number): string {
  const verb = uploadedCount === 1 ? "Se subió" : "Se subieron";
  const noun = totalCount === 1 ? "adjunto" : "adjuntos";
  return uploadedCount === totalCount
    ? `${verb} ${uploadedCount} ${noun}.`
    : `${verb} ${uploadedCount} de ${totalCount} ${noun}.`;
}

function describeFailed(fileNames: readonly string[]): string {
  const target = fileNames.length === 1 ? "ese archivo" : "esos archivos";
  return `No se pudo subir: ${fileNames.join(", ")}. Volvé a intentarlo con ${target}.`;
}

function describeUnconfirmed(fileNames: readonly string[]): string {
  const pronoun = fileNames.length === 1 ? "subirlo" : "subirlos";
  return `No pudimos confirmar si se subió: ${fileNames.join(", ")}. Revisá la lista de adjuntos antes de volver a ${pronoun}.`;
}

// RF-ADJ-01: cada archivo es independiente; el aviso nombra los que no llegaron.
function announceOutcomes(
  fileNames: readonly string[],
  outcomes: readonly UploadOutcome[],
): void {
  const namesWith = (outcome: UploadOutcome) =>
    fileNames.filter((_, index) => outcomes[index] === outcome);
  const uploadedCount = namesWith("uploaded").length;
  const failedNames = namesWith("failed");
  const unconfirmedNames = namesWith("unconfirmed");

  if (uploadedCount === outcomes.length) {
    toast.success(describeUploaded(uploadedCount, outcomes.length));
    return;
  }
  const messages = [
    uploadedCount > 0 ? describeUploaded(uploadedCount, outcomes.length) : null,
    failedNames.length > 0 ? describeFailed(failedNames) : null,
    unconfirmedNames.length > 0 ? describeUnconfirmed(unconfirmedNames) : null,
  ];
  toast.error(messages.filter((message) => message !== null).join(" "));
}

async function uploadFile(
  upload: PreparedUpload,
  file: File,
): Promise<UploadOutcome> {
  try {
    const response = await fetch(upload.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": upload.contentType },
      body: file,
    });
    if (!response.ok) {
      return "failed";
    }
  } catch {
    return "failed";
  }
  try {
    const result = await completeAttachmentUploadAction(upload.uploadId);
    return result.status === "success" ? "uploaded" : "failed";
  } catch {
    return "unconfirmed";
  }
}

// RF-ADJ-01 y RF-ADJ-04: pide las cargas al servidor, sube cada archivo y avisa el resultado. Devuelve si el servidor aceptó la carga.
export async function uploadChosenFiles(
  target: AttachmentTarget,
  chosenFiles: readonly ChosenFile[],
): Promise<boolean> {
  const uploadableFiles = chosenFiles.filter(isUploadable);
  try {
    const request = await requestAttachmentUploadsAction(
      target,
      uploadableFiles.map(({ fileName, contentType, sizeBytes }) => ({
        fileName,
        contentType,
        sizeBytes,
      })),
    );
    if (request.status !== "success") {
      toast.error(
        request.status === "rejected"
          ? request.message
          : UNEXPECTED_REQUEST_MESSAGE,
      );
      return false;
    }
    const outcomes = await Promise.all(
      request.uploads.map((upload, index) => {
        const chosenFile = uploadableFiles[index];
        return chosenFile ? uploadFile(upload, chosenFile.file) : "failed";
      }),
    );
    announceOutcomes(
      request.uploads.map((upload) => upload.fileName),
      outcomes,
    );
    return true;
  } catch {
    toast.error(UNEXPECTED_REQUEST_MESSAGE);
    return false;
  }
}
