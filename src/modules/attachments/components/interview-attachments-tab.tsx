import type { ReactNode } from "react";

import { loadAttachmentsPanel } from "./attachments-panel";

const ATTACHMENTS_TAB_LABEL = "Adjuntos";

export type AttachmentsTab = { label: string; content: ReactNode };

// RF-ENT-03 y RF-ADJ-01: la pestaña Adjuntos del detalle, solo para quien puede verlos.
export async function loadInterviewAttachmentsTab({
  interviewId,
  canChangeAttachments,
}: {
  interviewId: string;
  canChangeAttachments: boolean;
}): Promise<AttachmentsTab | null> {
  const panel = await loadAttachmentsPanel(
    { kind: "admissionInterview", id: interviewId },
    canChangeAttachments,
  );
  if (!panel) {
    return null;
  }
  return {
    label: `${ATTACHMENTS_TAB_LABEL} (${panel.count})`,
    content: panel.content,
  };
}
