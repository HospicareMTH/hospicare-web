"use client";

import { PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";

import { ClinicalTextForm } from "@/components/shared/clinical-text-form";
import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { Button } from "@/components/ui/button";

import { registerMedicalOrderAction } from "../actions";
import { MEDICAL_ORDER_TEXT_LIMITS } from "../tables";

// RF-IND-02 y RF-CFG-06: cada indicación nueva empieza con la plantilla vigente.
export function MedicalOrderComposer({
  guestId,
  signature,
  template,
}: {
  guestId: string;
  signature: string;
  template: string;
}) {
  const [isWriting, setIsWriting] = useState(false);

  if (!isWriting) {
    return (
      <Button
        className={`${DIALOG_BUTTON_CLASS_NAME} self-start`}
        onClick={() => setIsWriting(true)}
      >
        <HugeiconsIcon
          icon={PlusSignIcon}
          data-icon="inline-start"
          aria-hidden="true"
        />
        Nueva indicación
      </Button>
    );
  }

  return (
    <ClinicalTextForm
      label="Nueva indicación"
      limits={MEDICAL_ORDER_TEXT_LIMITS}
      hint="Empieza con la plantilla: ajustala y completala para este huésped."
      textareaClassName="h-[28rem] field-sizing-fixed resize-y"
      initialText={template}
      signature={signature}
      submitLabel="Registrar indicación"
      pendingLabel="Registrando…"
      successMessage="Indicación registrada."
      save={(input) => registerMedicalOrderAction(guestId, input)}
      onSaved={() => setIsWriting(false)}
      onCancel={() => setIsWriting(false)}
    />
  );
}
