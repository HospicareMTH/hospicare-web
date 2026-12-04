import type { ReactNode } from "react";

import { getCurrentUser, hasPermission } from "@/modules/access";

import type { AttachmentTarget, AttachmentTargetKind } from "../schemas";
import { findTargetPermission, listAttachmentsOfTarget } from "../service";
import { AttachmentsEditor } from "./attachments-editor";
import { AttachmentsTable } from "./attachments-table";

export type AttachmentsPanel = { count: number | null; content: ReactNode };

// RF-ADJ-01: al ver el registro, los adjuntos se consultan y se abren, sin cambios.
export async function loadAttachmentsPanel(
  target: AttachmentTarget,
): Promise<AttachmentsPanel | null> {
  const { access } = await getCurrentUser();
  if (!hasPermission(access, findTargetPermission(target.kind, "view"))) {
    return null;
  }
  const attachments = await listAttachmentsOfTarget(target);
  return {
    count: attachments.length,
    content: (
      <AttachmentsTable attachments={attachments} targetKind={target.kind} />
    ),
  };
}

// RF-ADJ-01 y RF-ADJ-03: al crear (sin id) o editar el registro, el editor para agregar y eliminar adjuntos según los permisos.
export async function loadAttachmentsEditorPanel(
  targetKind: AttachmentTargetKind,
  targetId: string | null,
): Promise<AttachmentsPanel | null> {
  const { access } = await getCurrentUser();
  if (!hasPermission(access, findTargetPermission(targetKind, "view"))) {
    return null;
  }
  const canUpload = hasPermission(
    access,
    findTargetPermission(targetKind, "create"),
  );
  if (targetId === null) {
    return canUpload
      ? {
          count: null,
          content: (
            <AttachmentsEditor
              targetKind={targetKind}
              attachments={[]}
              canUpload
              canRemove={false}
            />
          ),
        }
      : null;
  }
  const attachments = await listAttachmentsOfTarget({
    kind: targetKind,
    id: targetId,
  });
  return {
    count: attachments.length,
    content: (
      <AttachmentsEditor
        targetKind={targetKind}
        attachments={attachments}
        canUpload={canUpload}
        canRemove={hasPermission(
          access,
          findTargetPermission(targetKind, "delete"),
        )}
      />
    ),
  };
}
