import type { AttachmentTargetKind } from "../schemas";

type AttachmentTargetTexts = {
  emptyMessage: string;
  removalDescription: string;
};

const KEPT_FILE_NOTICE =
  "y no se puede recuperar desde la aplicación. El archivo se conserva guardado y la eliminación queda en el registro de actividad.";

export const ATTACHMENT_TARGET_TEXTS: Record<
  AttachmentTargetKind,
  AttachmentTargetTexts
> = {
  admissionInterview: {
    emptyMessage: "Esta entrevista no tiene adjuntos.",
    removalDescription: `Deja de verse en esta entrevista ${KEPT_FILE_NOTICE}`,
  },
  physicalEvaluation: {
    emptyMessage: "Esta evaluación física de ingreso no tiene adjuntos.",
    removalDescription: `Deja de verse en esta evaluación física de ingreso ${KEPT_FILE_NOTICE}`,
  },
};
