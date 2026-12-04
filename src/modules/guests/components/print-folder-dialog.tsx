"use client";

import { PrinterIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { unstable_rethrow } from "next/navigation";
import { type ReactNode, useId, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  type ChecklistItem,
  ChecklistField,
} from "@/components/shared/checklist-field";
import { YesNoField } from "@/components/shared/form-fields";
import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";

import {
  buildGuestFolderPath,
  FOLDER_UNAVAILABLE_MESSAGE,
  type FolderPrintOption,
  type FolderPrintOptions,
  type FolderSelection,
  type LoadFolderPrintOptions,
  PRINT_FOLDER_LABEL,
} from "../schemas";

const ANNULLED_EPICRISES_QUESTION = "¿Incluir las epicrisis anuladas?";
const ATTACHMENTS_QUESTION = "¿Incluir los adjuntos?";

type GroupChoice = {
  isIncluded: boolean;
  selectedIds: ReadonlySet<string>;
};

function startWithEverything(options: readonly FolderPrintOption[]) {
  return {
    isIncluded: true,
    selectedIds: new Set(options.map((option) => option.id)),
  };
}

function toChecklistItems(
  options: readonly FolderPrintOption[],
): ChecklistItem[] {
  return options.map((option) => ({
    id: option.id,
    label: option.label,
    description: option.unprintableReason,
  }));
}

// RF-DOC-02: un grupo que no se ofreció sale completo; un "Sí" sin nada marcado cuenta como "No".
function toSelectedIds(
  options: readonly FolderPrintOption[],
  choice: GroupChoice,
): string[] | null {
  if (options.length === 0) {
    return null;
  }
  if (!choice.isIncluded) {
    return [];
  }
  return options
    .map((option) => option.id)
    .filter((id) => choice.selectedIds.has(id));
}

function hasOptions(options: FolderPrintOptions): boolean {
  return options.annulledEpicrises.length > 0 || options.attachments.length > 0;
}

function openFolder(guestId: string, selection?: FolderSelection): void {
  window.open(buildGuestFolderPath(guestId, selection), "_blank", "noopener");
}

function GroupChoiceFields({
  id,
  question,
  options,
  choice,
  onChoiceChange,
  selectAllLabel,
  selectNoneLabel,
}: {
  id: string;
  question: string;
  options: readonly FolderPrintOption[];
  choice: GroupChoice;
  onChoiceChange: (choice: GroupChoice) => void;
  selectAllLabel: string;
  selectNoneLabel: string;
}) {
  if (options.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col gap-3">
      <YesNoField
        id={`${id}-included`}
        label={question}
        value={choice.isIncluded}
        onValueChange={(isIncluded) =>
          onChoiceChange({ ...choice, isIncluded })
        }
      />
      {choice.isIncluded && (
        <ChecklistField
          id={`${id}-items`}
          legend={question}
          items={toChecklistItems(options)}
          selectedIds={choice.selectedIds}
          onSelectedIdsChange={(selectedIds) =>
            onChoiceChange({ ...choice, selectedIds })
          }
          selectAllLabel={selectAllLabel}
          selectNoneLabel={selectNoneLabel}
        />
      )}
    </div>
  );
}

export function PrintFolderDialog({
  guestId,
  options,
  onClose,
}: {
  guestId: string;
  options: FolderPrintOptions;
  onClose: () => void;
}) {
  const id = useId();
  const [epicrisesChoice, setEpicrisesChoice] = useState<GroupChoice>(() =>
    startWithEverything(options.annulledEpicrises),
  );
  const [attachmentsChoice, setAttachmentsChoice] = useState<GroupChoice>(() =>
    startWithEverything(options.attachments),
  );

  function print() {
    openFolder(guestId, {
      annulledEpicrisisIds: toSelectedIds(
        options.annulledEpicrises,
        epicrisesChoice,
      ),
      attachmentIds: toSelectedIds(options.attachments, attachmentsChoice),
    });
    onClose();
  }

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle className="text-lg">{PRINT_FOLDER_LABEL}</DialogTitle>
        </DialogHeader>
        <FieldGroup className="gap-6">
          <GroupChoiceFields
            id={`${id}-epicrises`}
            question={ANNULLED_EPICRISES_QUESTION}
            options={options.annulledEpicrises}
            choice={epicrisesChoice}
            onChoiceChange={setEpicrisesChoice}
            selectAllLabel="Todas"
            selectNoneLabel="Ninguna"
          />
          <GroupChoiceFields
            id={`${id}-attachments`}
            question={ATTACHMENTS_QUESTION}
            options={options.attachments}
            choice={attachmentsChoice}
            onChoiceChange={setAttachmentsChoice}
            selectAllLabel="Todos"
            selectNoneLabel="Ninguno"
          />
        </FieldGroup>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" className={DIALOG_BUTTON_CLASS_NAME}>
              Cancelar
            </Button>
          </DialogClose>
          <Button className={DIALOG_BUTTON_CLASS_NAME} onClick={print}>
            <HugeiconsIcon
              icon={PrinterIcon}
              data-icon="inline-start"
              aria-hidden="true"
            />
            {PRINT_FOLDER_LABEL}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type FolderPrintRequest = { guestId: string; options: FolderPrintOptions };

// RF-DOC-02: la ventana aparece solo si hay epicrisis anuladas o adjuntos para elegir.
export function useFolderPrint(loadOptions: LoadFolderPrintOptions): {
  isLoading: boolean;
  printFolder: (guestId: string) => void;
  dialog: ReactNode;
} {
  const [isLoading, startLoading] = useTransition();
  const [request, setRequest] = useState<FolderPrintRequest | null>(null);

  function printFolder(guestId: string) {
    startLoading(async () => {
      try {
        const result = await loadOptions(guestId);
        if (result.status === "rejected") {
          toast.error(result.message);
          return;
        }
        if (!hasOptions(result.options)) {
          openFolder(guestId);
          return;
        }
        setRequest({ guestId, options: result.options });
      } catch (error) {
        unstable_rethrow(error);
        console.error(
          "No se pudieron preparar las opciones de la carpeta.",
          error,
        );
        toast.error(FOLDER_UNAVAILABLE_MESSAGE);
      }
    });
  }

  return {
    isLoading,
    printFolder,
    dialog: request && (
      <PrintFolderDialog
        guestId={request.guestId}
        options={request.options}
        onClose={() => setRequest(null)}
      />
    ),
  };
}
