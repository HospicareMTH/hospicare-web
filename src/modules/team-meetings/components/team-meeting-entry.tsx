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
  annulTeamMeetingAction,
  updateTeamMeetingAction,
} from "../actions";
import { CLARIFICATION_LABEL } from "../schemas";
import { TEAM_MEETING_CLARIFICATION_TEXT_LIMITS } from "../tables";
import { TeamMeetingForm } from "./team-meeting-form";

const ACTION_BUTTON_CLASS_NAME = "h-9 px-2 text-sm";

export type TeamMeetingEntryData = ClinicalRecordByline & {
  id: string;
  version: string;
  meetingDate: string;
  meetingDateLabel: string;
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

export function TeamMeetingEntry({
  meeting,
  today,
}: {
  meeting: TeamMeetingEntryData;
  today: string;
}) {
  const [mode, setMode] = useState<EntryMode>("reading");
  const [isAnnulling, setIsAnnulling] = useState(false);
  const canClarify = meeting.clarificationSignature !== null;
  const hasActions = meeting.canEdit || meeting.canAnnul || canClarify;

  return (
    <li className="flex flex-col gap-3 border-t py-5 first:border-t-0">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-lg font-semibold tabular-nums">
            Reunión del {meeting.meetingDateLabel}
          </h2>
          {meeting.isLocked && <LockedRecordBadge />}
        </div>
        <p className="text-sm text-muted-foreground">
          <Byline byline={meeting} prefix="Registrada" />
        </p>
      </div>

      {mode === "editing" ? (
        <TeamMeetingForm
          initialMeeting={{
            meetingDate: meeting.meetingDate,
            text: meeting.text,
          }}
          today={today}
          submitLabel="Guardar cambios"
          pendingLabel="Guardando…"
          successMessage="Guardaste los cambios."
          save={(input) =>
            updateTeamMeetingAction(meeting.id, meeting.version, input)
          }
          onSaved={() => setMode("reading")}
          onCancel={() => setMode("reading")}
        />
      ) : (
        <p className="max-w-prose text-base whitespace-pre-line">
          {meeting.text}
        </p>
      )}

      {(meeting.editableUntilLabel || meeting.modifiedAtLabel) && (
        <p className="text-sm text-muted-foreground">
          {meeting.modifiedAtLabel &&
            `Modificada el ${meeting.modifiedAtLabel}. `}
          {meeting.editableUntilLabel &&
            `Podés corregirla hasta el ${meeting.editableUntilLabel}.`}
        </p>
      )}

      <ClarificationList
        clarifications={meeting.clarifications}
        label={CLARIFICATION_LABEL}
      />

      {mode === "clarifying" && meeting.clarificationSignature && (
        <ClinicalTextForm
          label="Nota aclaratoria"
          limits={TEAM_MEETING_CLARIFICATION_TEXT_LIMITS}
          signature={meeting.clarificationSignature}
          submitLabel="Guardar nota"
          pendingLabel="Guardando…"
          successMessage="Nota aclaratoria agregada."
          save={(input) => addClarificationAction(meeting.id, input)}
          onSaved={() => setMode("reading")}
          onCancel={() => setMode("reading")}
        />
      )}

      {mode === "reading" && hasActions && (
        <div className="flex flex-wrap gap-1">
          {meeting.canEdit && (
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
          {meeting.canAnnul && (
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
          title={`Anular la reunión del ${meeting.meetingDateLabel}`}
          description="Sale del historial y ya no se va a poder modificar ni agregarle notas. No se borra: quedan registrados quién la anuló, cuándo y el motivo. No se puede deshacer."
          submitLabel="Anular reunión"
          successMessage="Reunión anulada."
          annul={(input) => annulTeamMeetingAction(meeting.id, input)}
          onClose={() => setIsAnnulling(false)}
        />
      )}
    </li>
  );
}
