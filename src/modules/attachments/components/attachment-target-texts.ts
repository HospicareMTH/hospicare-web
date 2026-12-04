import type { AttachmentTargetKind } from "../schemas";

type AttachmentTargetTexts = {
  emptyMessage: string;
  saveNotice: string;
  removalRetryHint: string;
};

export const ATTACHMENT_TARGET_TEXTS: Record<
  AttachmentTargetKind,
  AttachmentTargetTexts
> = {
  admissionInterview: {
    emptyMessage: "Esta entrevista no tiene adjuntos.",
    saveNotice: "Se suben al guardar la entrevista.",
    removalRetryHint: "Volvé a editar la entrevista para intentarlo de nuevo.",
  },
  physicalEvaluation: {
    emptyMessage: "Esta evaluación física de ingreso no tiene adjuntos.",
    saveNotice: "Se suben al guardar la evaluación.",
    removalRetryHint:
      "Volvé a modificar la evaluación para intentarlo de nuevo.",
  },
};
