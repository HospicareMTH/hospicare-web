import { getCurrentUser, hasPermission } from "@/modules/access";

import { loadAttachmentsPanel } from "./attachments-panel";

const SECTION_TITLE_ID = "physical-evaluation-attachments-title";
const PENDING_EVALUATION_MESSAGE =
  "Vas a poder adjuntar documentos después de guardar la evaluación física de ingreso.";

// RF-FIS-02 y RF-ADJ-01: los adjuntos de la evaluación física, que tiene que existir antes.
export async function PhysicalEvaluationAttachmentsSection({
  physicalEvaluationId,
  canChangeAttachments,
}: {
  physicalEvaluationId: string | null;
  canChangeAttachments: boolean;
}) {
  if (!physicalEvaluationId) {
    const { access } = await getCurrentUser();
    const canUploadLater =
      canChangeAttachments &&
      hasPermission(access, "guests.physical_evaluation_attachments.create");
    return canUploadLater ? (
      <p className="text-base text-muted-foreground">
        {PENDING_EVALUATION_MESSAGE}
      </p>
    ) : null;
  }
  const panel = await loadAttachmentsPanel(
    { kind: "physicalEvaluation", id: physicalEvaluationId },
    canChangeAttachments,
  );
  if (!panel) {
    return null;
  }
  return (
    <section aria-labelledby={SECTION_TITLE_ID} className="flex flex-col gap-4">
      <h2 id={SECTION_TITLE_ID} className="text-lg font-semibold">
        Adjuntos ({panel.count})
      </h2>
      {panel.content}
    </section>
  );
}
