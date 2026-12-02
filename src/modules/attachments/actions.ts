"use server";

import { forbidden } from "next/navigation";

import {
  getCurrentUser,
  hasPermission,
  requirePermission,
} from "@/modules/access";
import {
  type FailedActionResult,
  type OperationResult,
  refreshOnSuccess,
  reject,
  toRejectedResult,
} from "@/platform/operation-result";

import {
  type AttachmentFile,
  type AttachmentTarget,
  attachmentTargetSchema,
  attachmentUploadRequestSchema,
} from "./schemas";
import {
  ATTACHMENT_REJECTION_MESSAGES,
  completeAttachmentUpload,
  findAttachmentTarget,
  findTargetPermission,
  findUploadTarget,
  removeAttachment,
  requestAttachmentUploads,
  type RequestUploadsResult,
} from "./service";

export async function requestAttachmentUploadsAction(
  target: AttachmentTarget,
  files: AttachmentFile[],
): Promise<RequestUploadsResult | FailedActionResult> {
  const parsedTarget = attachmentTargetSchema.safeParse(target);
  if (!parsedTarget.success) {
    await getCurrentUser();
    return reject(ATTACHMENT_REJECTION_MESSAGES.targetNotFound);
  }
  const { access } = await requirePermission(
    findTargetPermission(parsedTarget.data.kind, "create"),
  );
  const parsedFiles = attachmentUploadRequestSchema.safeParse(files);
  if (!parsedFiles.success) {
    return toRejectedResult(parsedFiles.error);
  }
  return requestAttachmentUploads(
    access.userId,
    parsedTarget.data,
    parsedFiles.data,
  );
}

export async function completeAttachmentUploadAction(
  uploadId: string,
): Promise<OperationResult> {
  const { access } = await getCurrentUser();
  const target = await findUploadTarget(uploadId);
  if (!target) {
    return reject(ATTACHMENT_REJECTION_MESSAGES.uploadNotFound);
  }
  if (!hasPermission(access, findTargetPermission(target.kind, "create"))) {
    forbidden();
  }
  return refreshOnSuccess(
    await completeAttachmentUpload(access.userId, uploadId),
  );
}

export async function removeAttachmentAction(
  attachmentId: string,
): Promise<OperationResult> {
  const { access } = await getCurrentUser();
  const target = await findAttachmentTarget(attachmentId);
  if (!target) {
    return reject(ATTACHMENT_REJECTION_MESSAGES.attachmentNotFound);
  }
  if (!hasPermission(access, findTargetPermission(target.kind, "delete"))) {
    forbidden();
  }
  return refreshOnSuccess(await removeAttachment(access.userId, attachmentId));
}
