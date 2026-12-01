import type { ReactNode } from "react";

import { getCurrentUser, hasPermission } from "@/modules/access";

import { listInterviewAttachments } from "../service";
import { AttachmentsTable } from "./attachments-table";
import { UploadAttachmentsButton } from "./upload-attachments-button";

const ATTACHMENTS_TAB_LABEL = "Adjuntos";
const EMPTY_INTERVIEW_ATTACHMENTS_MESSAGE =
  "Esta entrevista no tiene adjuntos.";

export type AttachmentsTab = { label: string; content: ReactNode };

// RF-ENT-03 y RF-ADJ-01: la pestaña Adjuntos del detalle, solo para quien puede verlos.
export async function loadInterviewAttachmentsTab({
  interviewId,
  canChangeAttachments,
}: {
  interviewId: string;
  canChangeAttachments: boolean;
}): Promise<AttachmentsTab | null> {
  const { access } = await getCurrentUser();
  if (!hasPermission(access, "admissions.attachments.view")) {
    return null;
  }
  const attachments = await listInterviewAttachments(interviewId);
  const canUpload =
    canChangeAttachments &&
    hasPermission(access, "admissions.attachments.create");
  const canRemove =
    canChangeAttachments &&
    hasPermission(access, "admissions.attachments.delete");

  return {
    label: `${ATTACHMENTS_TAB_LABEL} (${attachments.length})`,
    content: (
      <div className="flex flex-col gap-4">
        {canUpload && (
          <div className="flex justify-end">
            <UploadAttachmentsButton interviewId={interviewId} />
          </div>
        )}
        <AttachmentsTable
          attachments={attachments}
          emptyMessage={EMPTY_INTERVIEW_ATTACHMENTS_MESSAGE}
          canRemove={canRemove}
        />
      </div>
    ),
  };
}
