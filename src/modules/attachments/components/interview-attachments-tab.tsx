import type { ReactNode } from "react";

import { getCurrentUser, hasPermission } from "@/modules/access";

import { findTargetPermission, listAttachmentsOfTarget } from "../service";
import { loadAttachmentsPanel } from "./attachments-panel";
import { InterviewAttachmentsEditor } from "./interview-attachments-editor";

const ATTACHMENTS_TAB_LABEL = "Adjuntos";
const TARGET_KIND = "admissionInterview";

export type AttachmentsTab = { label: string; content: ReactNode };

function labelWithCount(count: number): string {
  return `${ATTACHMENTS_TAB_LABEL} (${count})`;
}

// RF-ENT-03 y RF-ADJ-01: al ver la entrevista, los adjuntos se consultan y se abren, sin cambios.
export async function loadInterviewAttachmentsTab({
  interviewId,
}: {
  interviewId: string;
}): Promise<AttachmentsTab | null> {
  const panel = await loadAttachmentsPanel(
    { kind: TARGET_KIND, id: interviewId },
    false,
  );
  if (!panel) {
    return null;
  }
  return { label: labelWithCount(panel.count), content: panel.content };
}

// RF-ADJ-01 y RF-ADJ-03: al crear (sin id) o editar la entrevista, la pestaña para agregar y eliminar adjuntos según los permisos.
export async function loadInterviewAttachmentsEditorTab(
  interviewId: string | null,
): Promise<AttachmentsTab | null> {
  const { access } = await getCurrentUser();
  if (!hasPermission(access, findTargetPermission(TARGET_KIND, "view"))) {
    return null;
  }
  const canUpload = hasPermission(
    access,
    findTargetPermission(TARGET_KIND, "create"),
  );
  if (interviewId === null) {
    return canUpload
      ? {
          label: ATTACHMENTS_TAB_LABEL,
          content: (
            <InterviewAttachmentsEditor
              attachments={[]}
              canUpload
              canRemove={false}
            />
          ),
        }
      : null;
  }
  const attachments = await listAttachmentsOfTarget({
    kind: TARGET_KIND,
    id: interviewId,
  });
  return {
    label: labelWithCount(attachments.length),
    content: (
      <InterviewAttachmentsEditor
        attachments={attachments}
        canUpload={canUpload}
        canRemove={hasPermission(
          access,
          findTargetPermission(TARGET_KIND, "delete"),
        )}
      />
    ),
  };
}
