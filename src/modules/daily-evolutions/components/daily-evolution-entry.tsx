"use client";

import {
  Cancel01Icon,
  NoteAddIcon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";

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
  addClarificationAction,
  annulDailyEvolutionAction,
  updateDailyEvolutionAction,
} from "../actions";
import { CLARIFICATION_LABEL } from "../schemas";
import { DAILY_EVOLUTION_TEXT_LIMITS } from "../tables";

const ACTION_BUTTON_CLASS_NAME = "h-9 px-2 text-sm";

export type DailyEvolutionEntryData = ClinicalRecordByline & {
  id: string;
  version: string;
  text: string;
  isLocked: boolean;
  editableUntilLabel: string | null;
  modifiedAtLabel: string | null;
  clarifications: ClarificationEntry[];
  canEdit: boolean;
  canAnnul: boolean;
  clarificationSignature: string | null;
};

type EntryMode = "reading" | "editing" | "clarifying";

export function DailyEvolutionEntry({
  evolution,
}: {
  evolution: DailyEvolutionEntryData;
}) {
  const [mode, setMode] = useState<EntryMode>("reading");
  const [isAnnulling, setIsAnnulling] = useState(false);
  const canClarify = evolution.clarificationSignature !== null;
  const hasActions = evolution.canEdit || evolution.canAnnul || canClarify;

  return (
    <li className="flex flex-col gap-3 border-t py-5 first:border-t-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-sm text-muted-foreground">
          <Byline byline={evolution} />
        </p>
        {evolution.isLocked && <LockedRecordBadge />}
      </div>

      {mode === "editing" ? (
        <ClinicalTextForm
          label="Evolución"
          limits={DAILY_EVOLUTION_TEXT_LIMITS}
          initialText={evolution.text}
          submitLabel="Guardar cambios"
          pendingLabel="Guardando…"
          successMessage="Guardaste los cambios."
          save={(input) =>
            updateDailyEvolutionAction(evolution.id, evolution.version, input)
          }
          onSaved={() => setMode("reading")}
          onCancel={() => setMode("reading")}
        />
      ) : (
        <p className="max-w-prose text-base whitespace-pre-line">
          {evolution.text}
        </p>
      )}

      {(evolution.editableUntilLabel || evolution.modifiedAtLabel) && (
        <p className="text-sm text-muted-foreground">
          {evolution.modifiedAtLabel &&
            `Modificada el ${evolution.modifiedAtLabel}. `}
          {evolution.editableUntilLabel &&
            `Podés corregirla hasta el ${evolution.editableUntilLabel}.`}
        </p>
      )}

      <ClarificationList
        clarifications={evolution.clarifications}
        label={CLARIFICATION_LABEL}
      />

      {mode === "clarifying" && evolution.clarificationSignature && (
        <ClinicalTextForm
          label="Nota aclaratoria"
          limits={DAILY_EVOLUTION_TEXT_LIMITS}
          signature={evolution.clarificationSignature}
          submitLabel="Guardar nota"
          pendingLabel="Guardando…"
          successMessage="Nota aclaratoria agregada."
          save={(input) => addClarificationAction(evolution.id, input)}
          onSaved={() => setMode("reading")}
          onCancel={() => setMode("reading")}
        />
      )}

      {mode === "reading" && hasActions && (
        <div className="flex flex-wrap gap-1">
          {evolution.canEdit && (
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
          {evolution.canAnnul && (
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
          title={`Anular la evolución del ${evolution.timeLabel}`}
          description="Sale del historial y ya no se va a poder modificar ni agregarle notas. No se borra: quedan registrados quién la anuló, cuándo y el motivo. No se puede deshacer."
          submitLabel="Anular evolución"
          successMessage="Evolución anulada."
          annul={(input) => annulDailyEvolutionAction(evolution.id, input)}
          onClose={() => setIsAnnulling(false)}
        />
      )}
    </li>
  );
}
