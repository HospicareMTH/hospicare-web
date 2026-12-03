"use client";

import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Cancel01Icon,
  NoteAddIcon,
  PencilEdit02Icon,
  PrinterIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useLayoutEffect, useRef, useState } from "react";

import { AnnulmentDialog } from "@/components/shared/annulment-dialog";
import {
  Byline,
  type ClarificationEntry,
  ClarificationList,
  type ClinicalRecordByline,
  LockedRecordBadge,
} from "@/components/shared/clinical-record-byline";
import { ClinicalTextForm } from "@/components/shared/clinical-text-form";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

import {
  addMedicalOrderClarificationAction,
  annulMedicalOrderAction,
  updateMedicalOrderAction,
} from "../actions";
import { MEDICAL_ORDER_CLARIFICATION_LABEL } from "../schemas";
import {
  MEDICAL_ORDER_CLARIFICATION_TEXT_LIMITS,
  MEDICAL_ORDER_TEXT_LIMITS,
} from "../tables";

const ACTION_BUTTON_CLASS_NAME = "h-9 px-2 text-sm";

export type MedicalOrderEntryData = ClinicalRecordByline & {
  id: string;
  version: string;
  text: string;
  isLocked: boolean;
  pdfHref: string;
  editableUntilLabel: string | null;
  modifiedAtLabel: string | null;
  clarifications: ClarificationEntry[];
  canEdit: boolean;
  canAnnul: boolean;
  clarificationSignature: string | null;
};

type EntryMode = "reading" | "editing" | "clarifying";

function hasHiddenOverflow(element: HTMLElement): boolean {
  return element.scrollHeight > element.clientHeight;
}

// RF-IND-01: las indicaciones son largas; cerradas muestran sus primeros renglones.
function MedicalOrderText({ text }: { text: string }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);
  const textRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const textElement = textRef.current;
    if (isExpanded || !textElement) {
      return;
    }
    const measure = () => setIsTruncated(hasHiddenOverflow(textElement));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [isExpanded]);

  return (
    <Collapsible
      open={isExpanded}
      onOpenChange={setIsExpanded}
      className="flex flex-col items-start gap-2"
    >
      <CollapsibleContent
        forceMount
        ref={textRef}
        className="max-w-prose text-base whitespace-pre-line data-[state=closed]:line-clamp-8"
      >
        {text}
      </CollapsibleContent>
      {isTruncated && (
        <CollapsibleTrigger asChild>
          <Button variant="ghost" className={ACTION_BUTTON_CLASS_NAME}>
            <HugeiconsIcon
              icon={isExpanded ? ArrowUp01Icon : ArrowDown01Icon}
              data-icon="inline-start"
              aria-hidden="true"
            />
            {isExpanded ? "Mostrar menos" : "Mostrar completa"}
          </Button>
        </CollapsibleTrigger>
      )}
    </Collapsible>
  );
}

export function MedicalOrderEntry({
  medicalOrder,
}: {
  medicalOrder: MedicalOrderEntryData;
}) {
  const [mode, setMode] = useState<EntryMode>("reading");
  const [isAnnulling, setIsAnnulling] = useState(false);
  const canClarify = medicalOrder.clarificationSignature !== null;

  return (
    <li className="flex flex-col gap-3 border-t py-5 first:border-t-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-sm text-muted-foreground">
          <Byline byline={medicalOrder} />
        </p>
        {medicalOrder.isLocked && <LockedRecordBadge />}
      </div>

      {mode === "editing" ? (
        <ClinicalTextForm
          label="Indicación"
          limits={MEDICAL_ORDER_TEXT_LIMITS}
          textareaClassName="h-[28rem] field-sizing-fixed resize-y"
          initialText={medicalOrder.text}
          submitLabel="Guardar cambios"
          pendingLabel="Guardando…"
          successMessage="Guardaste los cambios."
          save={(input) =>
            updateMedicalOrderAction(
              medicalOrder.id,
              medicalOrder.version,
              input,
            )
          }
          onSaved={() => setMode("reading")}
          onCancel={() => setMode("reading")}
        />
      ) : (
        <MedicalOrderText text={medicalOrder.text} />
      )}

      {(medicalOrder.editableUntilLabel || medicalOrder.modifiedAtLabel) && (
        <p className="text-sm text-muted-foreground">
          {medicalOrder.modifiedAtLabel &&
            `Modificada el ${medicalOrder.modifiedAtLabel}. `}
          {medicalOrder.editableUntilLabel &&
            `Podés corregirla hasta el ${medicalOrder.editableUntilLabel}.`}
        </p>
      )}

      <ClarificationList
        clarifications={medicalOrder.clarifications}
        label={MEDICAL_ORDER_CLARIFICATION_LABEL}
      />

      {mode === "clarifying" && medicalOrder.clarificationSignature && (
        <ClinicalTextForm
          label={MEDICAL_ORDER_CLARIFICATION_LABEL}
          limits={MEDICAL_ORDER_CLARIFICATION_TEXT_LIMITS}
          signature={medicalOrder.clarificationSignature}
          submitLabel="Guardar nota"
          pendingLabel="Guardando…"
          successMessage="Nota aclaratoria agregada."
          save={(input) =>
            addMedicalOrderClarificationAction(medicalOrder.id, input)
          }
          onSaved={() => setMode("reading")}
          onCancel={() => setMode("reading")}
        />
      )}

      {mode === "reading" && (
        <div className="flex flex-wrap gap-1">
          {medicalOrder.canEdit && (
            <Button
              variant="ghost"
              className={ACTION_BUTTON_CLASS_NAME}
              onClick={() => setMode("editing")}
            >
              <HugeiconsIcon
                icon={PencilEdit02Icon}
                data-icon="inline-start"
                aria-hidden="true"
              />
              Editar
            </Button>
          )}
          {canClarify && (
            <Button
              variant="ghost"
              className={ACTION_BUTTON_CLASS_NAME}
              onClick={() => setMode("clarifying")}
            >
              <HugeiconsIcon
                icon={NoteAddIcon}
                data-icon="inline-start"
                aria-hidden="true"
              />
              Agregar nota aclaratoria
            </Button>
          )}
          <Button asChild variant="ghost" className={ACTION_BUTTON_CLASS_NAME}>
            <a href={medicalOrder.pdfHref} target="_blank" rel="noopener">
              <HugeiconsIcon
                icon={PrinterIcon}
                data-icon="inline-start"
                aria-hidden="true"
              />
              Imprimir
            </a>
          </Button>
          {medicalOrder.canAnnul && (
            <Button
              variant="ghost"
              className={`${ACTION_BUTTON_CLASS_NAME} text-destructive hover:text-destructive`}
              onClick={() => setIsAnnulling(true)}
            >
              <HugeiconsIcon
                icon={Cancel01Icon}
                data-icon="inline-start"
                aria-hidden="true"
              />
              Anular
            </Button>
          )}
        </div>
      )}

      {isAnnulling && (
        <AnnulmentDialog
          title={`Anular la indicación del ${medicalOrder.timeLabel}`}
          description="Sale del historial y ya no se va a poder modificar ni agregarle notas. No se borra: quedan registrados quién la anuló, cuándo y el motivo. No se puede deshacer."
          submitLabel="Anular indicación"
          successMessage="Indicación anulada."
          annul={(input) => annulMedicalOrderAction(medicalOrder.id, input)}
          onClose={() => setIsAnnulling(false)}
        />
      )}
    </li>
  );
}
