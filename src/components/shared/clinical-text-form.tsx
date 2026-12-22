"use client";

import {
  type FormEvent,
  type ReactNode,
  useId,
  useState,
  useTransition,
} from "react";

import { errorDescriptionId } from "@/components/shared/form-fields";
import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { RequiredFieldLabel } from "@/components/shared/required-field-label";
import { runAction } from "@/components/shared/run-action";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import type { TextLengthLimits } from "@/platform/field-validation";
import type { ActionResult } from "@/platform/operation-result";

type FieldErrors = Extract<ActionResult, { status: "invalid" }>["fieldErrors"];

const NUMBER_FORMAT = new Intl.NumberFormat("es-AR");

function describeLengthRange({ minLength, maxLength }: TextLengthLimits) {
  return `Entre ${NUMBER_FORMAT.format(minLength)} y ${NUMBER_FORMAT.format(maxLength)} caracteres.`;
}

// Texto clínico firmado: evoluciones, indicaciones, reuniones de equipo y sus notas aclaratorias.
export function ClinicalTextForm({
  label,
  limits,
  hint,
  textareaClassName = "min-h-32",
  initialText = "",
  signature,
  submitLabel,
  pendingLabel,
  successMessage,
  leadingField,
  save,
  onInvalid,
  onSaved,
  onCancel,
}: {
  label: string;
  limits: TextLengthLimits;
  hint?: string;
  textareaClassName?: string;
  initialText?: string;
  signature?: string;
  submitLabel: string;
  pendingLabel: string;
  successMessage: string;
  leadingField?: ReactNode;
  save: (input: { text: string }) => Promise<ActionResult>;
  onInvalid?: (fieldErrors: FieldErrors) => void;
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  const [text, setText] = useState(initialText);
  const [errors, setErrors] = useState<string[] | undefined>();
  const [isSaving, startSaving] = useTransition();
  const fieldId = useId();
  const hintId = useId();
  const signatureId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startSaving(async () => {
      const result = await runAction(() => save({ text }), successMessage);
      if (result?.status === "invalid") {
        setErrors(result.fieldErrors.text);
        onInvalid?.(result.fieldErrors);
      }
      if (result?.status === "success") {
        setText("");
        setErrors(undefined);
        onSaved?.();
      }
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {leadingField}
      <Field data-invalid={errors ? true : undefined}>
        <RequiredFieldLabel htmlFor={fieldId} className="text-base">
          {label}
        </RequiredFieldLabel>
        <Textarea
          id={fieldId}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setErrors(undefined);
          }}
          maxLength={limits.maxLength}
          required
          aria-invalid={errors ? true : undefined}
          aria-describedby={[
            hintId,
            signature ? signatureId : null,
            errors ? errorDescriptionId(fieldId) : null,
          ]
            .filter((elementId) => elementId !== null)
            .join(" ")}
          className={`${textareaClassName} text-base md:text-base`}
        />
        <FieldDescription id={hintId}>
          {describeLengthRange(limits)}
          {hint && ` ${hint}`}
        </FieldDescription>
        <FieldError
          id={errorDescriptionId(fieldId)}
          errors={errors?.map((message) => ({ message }))}
        />
      </Field>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {signature ? (
          <p id={signatureId} className="text-base text-muted-foreground">
            Se firma como{" "}
            <span className="font-medium text-foreground">{signature}</span>.
          </p>
        ) : (
          <span aria-hidden="true" />
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              className={DIALOG_BUTTON_CLASS_NAME}
            >
              Cancelar
            </Button>
          )}
          <Button
            type="submit"
            disabled={isSaving}
            className={DIALOG_BUTTON_CLASS_NAME}
          >
            {isSaving ? pendingLabel : submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
