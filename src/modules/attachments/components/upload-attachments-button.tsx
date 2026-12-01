"use client";

import { AlertCircleIcon, FileUploadIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { type ChangeEvent, type FormEvent, useId, useState } from "react";
import { toast } from "sonner";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import {
  completeInterviewAttachmentUploadAction,
  requestInterviewAttachmentUploadsAction,
} from "../actions";
import {
  ATTACHMENT_FILE_INPUT_ACCEPT,
  ATTACHMENT_UPLOAD_HELP,
  type AttachmentFile,
  findContentTypeByFileName,
  findFileProblem,
  findSelectionProblems,
  formatFileSize,
  labelContentType,
  type SelectedFile,
} from "../schemas";
import type { PreparedUpload } from "../service";

type ChosenFile = SelectedFile & { file: File; problem: string | null };

type UploadOutcome = "uploaded" | "failed" | "unconfirmed";

const UNEXPECTED_REQUEST_MESSAGE =
  "No se pudo preparar la carga. Volvé a intentarlo.";

function toChosenFile(file: File): ChosenFile {
  const selected: SelectedFile = {
    fileName: file.name,
    contentType: findContentTypeByFileName(file.name),
    sizeBytes: file.size,
  };
  return { ...selected, file, problem: findFileProblem(selected) };
}

function isUploadable(
  chosenFile: ChosenFile,
): chosenFile is ChosenFile & AttachmentFile {
  return chosenFile.problem === null && chosenFile.contentType !== null;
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
    const result = await completeInterviewAttachmentUploadAction(
      upload.uploadId,
    );
    return result.status === "success" ? "uploaded" : "failed";
  } catch {
    return "unconfirmed";
  }
}

export function UploadAttachmentsButton({
  interviewId,
}: {
  interviewId: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [chosenFiles, setChosenFiles] = useState<ChosenFile[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const inputId = useId();
  const helpId = useId();
  const selectionErrorId = useId();

  const selectionProblems =
    chosenFiles.length === 0 ? [] : findSelectionProblems(chosenFiles);
  const uploadableFiles = chosenFiles.filter(isUploadable);
  const canUpload =
    uploadableFiles.length > 0 &&
    uploadableFiles.length === chosenFiles.length &&
    selectionProblems.length === 0;

  function changeOpen(nextIsOpen: boolean) {
    if (isUploading) {
      return;
    }
    setIsOpen(nextIsOpen);
    setChosenFiles([]);
  }

  function chooseFiles(event: ChangeEvent<HTMLInputElement>) {
    setChosenFiles([...(event.target.files ?? [])].map(toChosenFile));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canUpload) {
      return;
    }
    setIsUploading(true);
    try {
      const request = await requestInterviewAttachmentUploadsAction(
        interviewId,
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
        return;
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
      setIsOpen(false);
      setChosenFiles([]);
    } catch {
      toast.error(UNEXPECTED_REQUEST_MESSAGE);
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={changeOpen}>
      <Button
        type="button"
        className={cn(DIALOG_BUTTON_CLASS_NAME, "w-full sm:w-auto")}
        onClick={() => changeOpen(true)}
      >
        <HugeiconsIcon
          icon={FileUploadIcon}
          data-icon="inline-start"
          aria-hidden="true"
        />
        Subir adjuntos
      </Button>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-lg">Subir adjuntos</DialogTitle>
          <DialogDescription className="text-base">
            Elegí los archivos y revisalos antes de subirlos.
          </DialogDescription>
        </DialogHeader>
        <form id={`${inputId}-form`} onSubmit={submit} noValidate>
          <Field data-invalid={selectionProblems.length > 0 ? true : undefined}>
            <FieldLabel htmlFor={inputId} className="text-base">
              Archivos
            </FieldLabel>
            <Input
              id={inputId}
              type="file"
              multiple
              accept={ATTACHMENT_FILE_INPUT_ACCEPT}
              onChange={chooseFiles}
              disabled={isUploading}
              aria-invalid={selectionProblems.length > 0 ? true : undefined}
              aria-describedby={[
                helpId,
                selectionProblems.length > 0 ? selectionErrorId : null,
              ]
                .filter((elementId) => elementId !== null)
                .join(" ")}
              className="h-10 text-base md:text-base"
            />
            <FieldDescription id={helpId}>
              {ATTACHMENT_UPLOAD_HELP}
            </FieldDescription>
            <FieldError
              id={selectionErrorId}
              errors={selectionProblems.map((message) => ({ message }))}
            />
          </Field>
        </form>
        {chosenFiles.length > 0 && (
          <ul
            aria-label="Archivos elegidos"
            className="flex flex-col divide-y rounded-xl border"
          >
            {chosenFiles.map((chosenFile, index) => (
              <li
                key={`${chosenFile.fileName}-${index}`}
                className="flex flex-col gap-1 px-3 py-2 text-base"
              >
                <span className="font-medium break-all">
                  {chosenFile.fileName}
                </span>
                {chosenFile.problem ? (
                  <span className="flex items-start gap-2 text-destructive">
                    <HugeiconsIcon
                      icon={AlertCircleIcon}
                      className="mt-1 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    {chosenFile.problem}
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    {chosenFile.contentType
                      ? labelContentType(chosenFile.contentType)
                      : null}{" "}
                    · {formatFileSize(chosenFile.sizeBytes)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button
              variant="outline"
              className={DIALOG_BUTTON_CLASS_NAME}
              disabled={isUploading}
            >
              Cancelar
            </Button>
          </DialogClose>
          <Button
            type="submit"
            form={`${inputId}-form`}
            disabled={!canUpload || isUploading}
            className={DIALOG_BUTTON_CLASS_NAME}
          >
            {isUploading ? "Subiendo…" : "Subir"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
