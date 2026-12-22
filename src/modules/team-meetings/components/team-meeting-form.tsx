"use client";

import { type ComponentProps, useId, useState } from "react";

import { ClinicalTextForm } from "@/components/shared/clinical-text-form";
import { DateInputField } from "@/components/shared/form-fields";
import type { ActionResult } from "@/platform/operation-result";

import type { TeamMeetingInput } from "../schemas";
import { TEAM_MEETING_TEXT_LIMITS } from "../tables";

const EMPTY_MEETING: TeamMeetingInput = { meetingDate: "", text: "" };

export function TeamMeetingForm({
  initialMeeting = EMPTY_MEETING,
  today,
  save,
  onSaved,
  ...textFormProps
}: Pick<
  ComponentProps<typeof ClinicalTextForm>,
  | "signature"
  | "submitLabel"
  | "pendingLabel"
  | "successMessage"
  | "onSaved"
  | "onCancel"
> & {
  initialMeeting?: TeamMeetingInput;
  today: string;
  save: (input: TeamMeetingInput) => Promise<ActionResult>;
}) {
  const [meetingDate, setMeetingDate] = useState(initialMeeting.meetingDate);
  const [dateErrors, setDateErrors] = useState<string[] | undefined>();
  const [savedCount, setSavedCount] = useState(0);
  const dateFieldId = useId();

  return (
    <ClinicalTextForm
      {...textFormProps}
      label="Resumen de la reunión"
      limits={TEAM_MEETING_TEXT_LIMITS}
      initialText={initialMeeting.text}
      leadingField={
        <div className="sm:max-w-60">
          <DateInputField
            key={savedCount}
            id={dateFieldId}
            label="Fecha de la reunión"
            value={meetingDate}
            onValueChange={(value) => {
              setMeetingDate(value);
              setDateErrors(undefined);
            }}
            latestIsoDate={today}
            errors={dateErrors}
          />
        </div>
      }
      save={({ text }) => save({ meetingDate, text })}
      onInvalid={(fieldErrors) => setDateErrors(fieldErrors.meetingDate)}
      onSaved={() => {
        setMeetingDate("");
        setDateErrors(undefined);
        setSavedCount((count) => count + 1);
        onSaved?.();
      }}
    />
  );
}
