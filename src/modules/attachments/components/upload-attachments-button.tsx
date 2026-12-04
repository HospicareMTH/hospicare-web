"use client";

import { FileUploadIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { type ChangeEvent, type FormEvent, useId, useState } from "react";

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
  ATTACHMENT_FILE_INPUT_ACCEPT,
  ATTACHMENT_UPLOAD_HELP,
  type AttachmentTarget,
} from "../schemas";
import {
  canUploadChosenFiles,
  type ChosenFile,
  findChosenFilesProblems,
  toChosenFile,
  uploadChosenFiles,
} from "./attachment-uploads";
import { ChosenFilesList } from "./chosen-files-list";

export function UploadAttachmentsButton({
  target,
}: {
  target: AttachmentTarget;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [chosenFiles, setChosenFiles] = useState<ChosenFile[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const inputId = useId();
  const helpId = useId();
  const selectionErrorId = useId();

  const selectionProblems = findChosenFilesProblems(chosenFiles);
  const canUpload = canUploadChosenFiles(chosenFiles);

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
      const wasRequested = await uploadChosenFiles(target, chosenFiles);
      if (wasRequested) {
        setIsOpen(false);
        setChosenFiles([]);
      }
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
          <ChosenFilesList
            label="Archivos elegidos"
            chosenFiles={chosenFiles}
          />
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
