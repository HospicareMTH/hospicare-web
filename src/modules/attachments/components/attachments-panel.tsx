import type { ReactNode } from "react";

import { getCurrentUser, hasPermission } from "@/modules/access";

import type { AttachmentTarget } from "../schemas";
import { findTargetPermission, listAttachmentsOfTarget } from "../service";
import { ATTACHMENT_TARGET_TEXTS } from "./attachment-target-texts";
import { AttachmentsTable } from "./attachments-table";
import { RemoveAttachmentButton } from "./remove-attachment-button";
import { UploadAttachmentsButton } from "./upload-attachments-button";

export type AttachmentsPanel = { count: number; content: ReactNode };

// RF-ADJ-01 a RF-ADJ-03: la lista y sus acciones, según los permisos del registro y si sigue abierto.
export async function loadAttachmentsPanel(
  target: AttachmentTarget,
  canChangeAttachments: boolean,
): Promise<AttachmentsPanel | null> {
  const { access } = await getCurrentUser();
  if (!hasPermission(access, findTargetPermission(target.kind, "view"))) {
    return null;
  }
  const attachments = await listAttachmentsOfTarget(target);
  const canUpload =
    canChangeAttachments &&
    hasPermission(access, findTargetPermission(target.kind, "create"));
  const canRemove =
    canChangeAttachments &&
    hasPermission(access, findTargetPermission(target.kind, "delete"));

  return {
    count: attachments.length,
    content: (
      <div className="flex flex-col gap-4">
        {canUpload && (
          <div className="flex justify-end">
            <UploadAttachmentsButton target={target} />
          </div>
        )}
        <AttachmentsTable
          attachments={attachments}
          targetKind={target.kind}
          renderRowAction={
            canRemove
              ? (attachment) => (
                  <RemoveAttachmentButton
                    attachmentId={attachment.id}
                    fileName={attachment.fileName}
                    description={
                      ATTACHMENT_TARGET_TEXTS[target.kind].removalDescription
                    }
                  />
                )
              : undefined
          }
        />
      </div>
    ),
  };
}
