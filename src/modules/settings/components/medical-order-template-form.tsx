"use client";

import { type FormEvent, useId, useState, useTransition } from "react";

import { EMPTY_VALUE_LABEL } from "@/components/shared/detail-list";
import { errorDescriptionId } from "@/components/shared/form-fields";
import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { runAction } from "@/components/shared/run-action";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

import { updateMedicalOrderTemplateAction } from "../actions";
import { MEDICAL_ORDER_TEMPLATE_MAX_LENGTH } from "../tables";

const TEMPLATE_LABEL = "Texto de la plantilla";
const NUMBER_FORMAT = new Intl.NumberFormat("es-AR");
// La plantilla inicial tiene unos 60 renglones: el campo se desplaza en lugar de ocupar toda la pantalla.
const TEMPLATE_BOX_CLASS_NAME =
  "h-[28rem] max-w-3xl text-base leading-relaxed md:text-base";

function describeLength(length: number): string {
  return `${NUMBER_FORMAT.format(length)} de ${NUMBER_FORMAT.format(MEDICAL_ORDER_TEMPLATE_MAX_LENGTH)} caracteres`;
}

function ReadOnlyMedicalOrderTemplate({ template }: { template: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-base font-medium">{TEMPLATE_LABEL}</h3>
      <div
        role="region"
        aria-label={TEMPLATE_LABEL}
        tabIndex={0}
        className={`${TEMPLATE_BOX_CLASS_NAME} overflow-y-auto rounded-lg border bg-muted/40 px-2.5 py-2 whitespace-pre-wrap focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none`}
      >
        {template || EMPTY_VALUE_LABEL}
      </div>
    </div>
  );
}

// RF-CFG-06: la plantilla con la que empieza cada indicación nueva.
export function MedicalOrderTemplateForm({
  template,
  version,
  canUpdate,
}: {
  template: string;
  version: string;
  canUpdate: boolean;
}) {
  const [text, setText] = useState(template);
  const [errors, setErrors] = useState<string[] | undefined>();
  const [isSaving, startSaving] = useTransition();
  const fieldId = useId();
  const lengthId = useId();

  if (!canUpdate) {
    return <ReadOnlyMedicalOrderTemplate template={template} />;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startSaving(async () => {
      const result = await runAction(
        () => updateMedicalOrderTemplateAction(version, { template: text }),
        "Guardaste la plantilla de indicaciones.",
      );
      if (result?.status === "invalid") {
        setErrors(result.fieldErrors.template);
      }
    });
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4"
      aria-label="Cambiar la plantilla de indicaciones"
    >
      <Field data-invalid={errors ? true : undefined} className="max-w-3xl">
        <FieldLabel htmlFor={fieldId} className="text-base">
          {TEMPLATE_LABEL}
        </FieldLabel>
        <Textarea
          id={fieldId}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setErrors(undefined);
          }}
          maxLength={MEDICAL_ORDER_TEMPLATE_MAX_LENGTH}
          spellCheck
          aria-invalid={errors ? true : undefined}
          aria-describedby={[
            lengthId,
            errors ? errorDescriptionId(fieldId) : null,
          ]
            .filter((elementId) => elementId !== null)
            .join(" ")}
          className={`${TEMPLATE_BOX_CLASS_NAME} field-sizing-fixed resize-y`}
        />
        <FieldDescription id={lengthId} className="tabular-nums">
          {describeLength(text.length)}
        </FieldDescription>
        <FieldError
          id={errorDescriptionId(fieldId)}
          errors={errors?.map((message) => ({ message }))}
        />
      </Field>
      <Button
        type="submit"
        disabled={isSaving}
        className={`${DIALOG_BUTTON_CLASS_NAME} self-start`}
      >
        {isSaving ? "Guardando…" : "Guardar plantilla"}
      </Button>
    </form>
  );
}
