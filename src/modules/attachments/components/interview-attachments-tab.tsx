import type { ReactNode } from "react";

import {
  type AttachmentsPanel,
  loadAttachmentsEditorPanel,
  loadAttachmentsPanel,
} from "./attachments-panel";

const ATTACHMENTS_TAB_LABEL = "Adjuntos";
const TARGET_KIND = "admissionInterview";

export type AttachmentsTab = { label: string; content: ReactNode };

function toTab(panel: AttachmentsPanel | null): AttachmentsTab | null {
  if (!panel) {
    return null;
  }
  return {
    label:
      panel.count === null
        ? ATTACHMENTS_TAB_LABEL
        : `${ATTACHMENTS_TAB_LABEL} (${panel.count})`,
    content: panel.content,
  };
}

// RF-ENT-03 y RF-ADJ-01: al ver la entrevista, los adjuntos se consultan y se abren, sin cambios.
export async function loadInterviewAttachmentsTab({
  interviewId,
}: {
  interviewId: string;
}): Promise<AttachmentsTab | null> {
  return toTab(
    await loadAttachmentsPanel({ kind: TARGET_KIND, id: interviewId }),
  );
}

// RF-ADJ-01 y RF-ADJ-03: al crear (sin id) o editar la entrevista, la pestaña para agregar y eliminar adjuntos según los permisos.
export async function loadInterviewAttachmentsEditorTab(
  interviewId: string | null,
): Promise<AttachmentsTab | null> {
  return toTab(await loadAttachmentsEditorPanel(TARGET_KIND, interviewId));
}
