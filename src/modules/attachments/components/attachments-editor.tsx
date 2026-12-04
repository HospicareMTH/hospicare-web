"use client";

import { Delete02Icon, FileUploadIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { type ChangeEvent, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { useAfterSaveTask } from "@/components/shared/after-save-tasks";
import { Button } from "@/components/ui/button";
import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { Field, FieldDescription, FieldError } from "@/components/ui/field";
import { cn } from "@/lib/utils";

import { removeAttachmentAction } from "../actions";
import {
  ATTACHMENT_FILE_INPUT_ACCEPT,
  ATTACHMENT_UPLOAD_HELP,
  type AttachmentTargetKind,
} from "../schemas";
import type { AttachmentView } from "../service";
import { ATTACHMENT_TARGET_TEXTS } from "./attachment-target-texts";
import {
  canUploadChosenFiles,
  type ChosenFile,
  findChosenFilesProblems,
  toChosenFile,
  uploadChosenFiles,
} from "./attachment-uploads";
import { AttachmentsTable } from "./attachments-table";
import { ChosenFilesList } from "./chosen-files-list";

const ROW_BUTTON_CLASS_NAME = "h-10 px-3 text-base";
const ADD_FILES_LABEL = "Agregar archivos";

function describeRemoved(removed: readonly AttachmentView[]): string {
  const [onlyRemoved] = removed;
  return removed.length === 1 && onlyRemoved
    ? `Se eliminó ${onlyRemoved.fileName}.`
    : `Se eliminaron ${removed.length} adjuntos.`;
}

function describeRemovalFailed(
  failed: readonly AttachmentView[],
  targetKind: AttachmentTargetKind,
): string {
  const fileNames = failed.map((attachment) => attachment.fileName);
  return `No se pudo eliminar: ${fileNames.join(", ")}. ${ATTACHMENT_TARGET_TEXTS[targetKind].removalRetryHint}`;
}

async function removeMarkedAttachment(
  attachment: AttachmentView,
): Promise<boolean> {
  try {
    const result = await removeAttachmentAction(attachment.id);
    return result.status === "success";
  } catch {
    return false;
  }
}

// RF-ADJ-03: los adjuntos marcados se eliminan recién al guardar el registro.
async function removeMarkedAttachments(
  markedAttachments: readonly AttachmentView[],
  targetKind: AttachmentTargetKind,
): Promise<void> {
  if (markedAttachments.length === 0) {
    return;
  }
  const outcomes = await Promise.all(
    markedAttachments.map(removeMarkedAttachment),
  );
  const removed = markedAttachments.filter((_, index) => outcomes[index]);
  const failed = markedAttachments.filter((_, index) => !outcomes[index]);
  if (removed.length > 0) {
    toast.success(describeRemoved(removed));
  }
  if (failed.length > 0) {
    toast.error(describeRemovalFailed(failed, targetKind));
  }
}

// RF-ADJ-01 y RF-ADJ-03: al crear o editar el registro se eligen archivos y se marcan adjuntos; todo se aplica después de guardarlo.
export function AttachmentsEditor({
  targetKind,
  attachments,
  canUpload,
  canRemove,
}: {
  targetKind: AttachmentTargetKind;
  attachments: AttachmentView[];
  canUpload: boolean;
  canRemove: boolean;
}) {
  const [chosenFiles, setChosenFiles] = useState<ChosenFile[]>([]);
  const [markedIds, setMarkedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const fileInput = useRef<HTMLInputElement>(null);
  const helpId = useId();
  const saveNoticeId = useId();
  const selectionErrorId = useId();

  const selectionProblems = findChosenFilesProblems(chosenFiles);
  const hasProblems =
    chosenFiles.length > 0 && !canUploadChosenFiles(chosenFiles);

  useAfterSaveTask({
    hasProblems,
    run: async (savedRecordId) => {
      const markedAttachments = attachments.filter((attachment) =>
        markedIds.has(attachment.id),
      );
      await Promise.all([
        chosenFiles.length > 0
          ? uploadChosenFiles(
              { kind: targetKind, id: savedRecordId },
              chosenFiles,
            )
          : null,
        removeMarkedAttachments(markedAttachments, targetKind),
      ]);
    },
  });

  function chooseFiles(event: ChangeEvent<HTMLInputElement>) {
    const newFiles = [...(event.target.files ?? [])].map(toChosenFile);
    setChosenFiles((current) => [...current, ...newFiles]);
    event.target.value = "";
  }

  function discardChosenFile(discardedIndex: number) {
    setChosenFiles((current) =>
      current.filter((_, index) => index !== discardedIndex),
    );
  }

  function toggleMarked(attachmentId: string) {
    setMarkedIds((current) => {
      const next = new Set(current);
      if (next.has(attachmentId)) {
        next.delete(attachmentId);
      } else {
        next.add(attachmentId);
      }
      return next;
    });
  }

  function renderRemovalToggle(attachment: AttachmentView) {
    const isMarked = markedIds.has(attachment.id);
    return (
      <div className="flex flex-col items-end gap-1 md:flex-row md:items-center md:justify-end md:gap-3">
        {isMarked && (
          <span className="text-sm text-destructive">
            Se elimina al guardar
          </span>
        )}
        <Button
          type="button"
          variant={isMarked ? "outline" : "ghost"}
          onClick={() => toggleMarked(attachment.id)}
          className={cn(
            ROW_BUTTON_CLASS_NAME,
            !isMarked && "text-destructive hover:text-destructive",
          )}
        >
          {isMarked ? (
            <>
              Deshacer{" "}
              <span className="sr-only">
                la eliminación de {attachment.fileName}
              </span>
            </>
          ) : (
            <>
              <HugeiconsIcon
                icon={Delete02Icon}
                data-icon="inline-start"
                aria-hidden="true"
              />
              Eliminar <span className="sr-only">{attachment.fileName}</span>
            </>
          )}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {canUpload && (
        <Field>
          <input
            ref={fileInput}
            type="file"
            multiple
            accept={ATTACHMENT_FILE_INPUT_ACCEPT}
            onChange={chooseFiles}
            aria-label={ADD_FILES_LABEL}
            tabIndex={-1}
            className="sr-only"
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => fileInput.current?.click()}
            aria-describedby={[
              helpId,
              saveNoticeId,
              selectionProblems.length > 0 ? selectionErrorId : null,
            ]
              .filter((elementId) => elementId !== null)
              .join(" ")}
            className={cn(DIALOG_BUTTON_CLASS_NAME, "w-full sm:w-fit")}
          >
            <HugeiconsIcon
              icon={FileUploadIcon}
              data-icon="inline-start"
              aria-hidden="true"
            />
            {ADD_FILES_LABEL}
          </Button>
          <FieldDescription id={helpId}>
            {ATTACHMENT_UPLOAD_HELP}
          </FieldDescription>
          <FieldDescription id={saveNoticeId}>
            {ATTACHMENT_TARGET_TEXTS[targetKind].saveNotice}
          </FieldDescription>
          <FieldError
            id={selectionErrorId}
            errors={selectionProblems.map((message) => ({ message }))}
          />
        </Field>
      )}
      {chosenFiles.length > 0 && (
        <ChosenFilesList
          label="Archivos para subir"
          chosenFiles={chosenFiles}
          renderAction={(chosenFile, index) => (
            <Button
              type="button"
              variant="ghost"
              onClick={() => discardChosenFile(index)}
              className={ROW_BUTTON_CLASS_NAME}
            >
              Quitar <span className="sr-only">{chosenFile.fileName}</span>
            </Button>
          )}
        />
      )}
      {(attachments.length > 0 || !canUpload) && (
        <AttachmentsTable
          attachments={attachments}
          targetKind={targetKind}
          renderRowAction={canRemove ? renderRemovalToggle : undefined}
        />
      )}
    </div>
  );
}
