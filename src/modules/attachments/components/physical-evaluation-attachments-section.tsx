import {
  type AttachmentsPanel,
  loadAttachmentsEditorPanel,
  loadAttachmentsPanel,
} from "./attachments-panel";

const SECTION_TITLE_ID_PREFIX = "physical-evaluation-attachments";
const SECTION_TITLE = "Adjuntos";
const TARGET_KIND = "physicalEvaluation";

function loadPanel(
  physicalEvaluationId: string | null,
  isEditing: boolean,
): Promise<AttachmentsPanel | null> {
  if (isEditing) {
    return loadAttachmentsEditorPanel(TARGET_KIND, physicalEvaluationId);
  }
  return physicalEvaluationId
    ? loadAttachmentsPanel({ kind: TARGET_KIND, id: physicalEvaluationId })
    : Promise.resolve(null);
}

// RF-FIS-02 y RF-ADJ-01: al cargar o modificar la evaluación física se agregan y se marcan adjuntos; al verla, solo se consultan.
export async function PhysicalEvaluationAttachmentsSection({
  physicalEvaluationId,
  isEditing,
}: {
  physicalEvaluationId: string | null;
  isEditing: boolean;
}) {
  const panel = await loadPanel(physicalEvaluationId, isEditing);
  if (!panel) {
    return null;
  }
  const titleId = `${SECTION_TITLE_ID_PREFIX}-${isEditing ? "edit" : "view"}-title`;
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-4">
      <h2 id={titleId} className="text-lg font-semibold">
        {panel.count === null
          ? SECTION_TITLE
          : `${SECTION_TITLE} (${panel.count})`}
      </h2>
      {panel.content}
    </section>
  );
}
