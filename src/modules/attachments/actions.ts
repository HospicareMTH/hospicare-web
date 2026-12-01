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
  attachmentTargetIdSchema,
  attachmentUploadIdSchema,
  attachmentUploadRequestSchema,
} from "./schemas";
import {
  ATTACHMENT_REJECTION_MESSAGES,
  completeAttachmentUpload,
  findAttachmentDeletePermission,
  removeAttachment,
  requestInterviewAttachmentUploads,
  type RequestUploadsResult,
} from "./service";

export async function requestInterviewAttachmentUploadsAction(
  interviewId: string,
  files: AttachmentFile[],
): Promise<RequestUploadsResult | FailedActionResult> {
  const { access } = await requirePermission("admissions.attachments.create");
  const parsedInterviewId = attachmentTargetIdSchema.safeParse(interviewId);
  if (!parsedInterviewId.success) {
    return reject(ATTACHMENT_REJECTION_MESSAGES.interviewNotFound);
  }
  const parsedFiles = attachmentUploadRequestSchema.safeParse(files);
  if (!parsedFiles.success) {
    return toRejectedResult(parsedFiles.error);
  }
  return requestInterviewAttachmentUploads(
    access.userId,
    parsedInterviewId.data,
    parsedFiles.data,
  );
}

export async function completeInterviewAttachmentUploadAction(
  uploadId: string,
): Promise<OperationResult> {
  const { access } = await requirePermission("admissions.attachments.create");
  const parsedUploadId = attachmentUploadIdSchema.safeParse(uploadId);
  if (!parsedUploadId.success) {
    return reject(ATTACHMENT_REJECTION_MESSAGES.uploadNotFound);
  }
  return refreshOnSuccess(
    await completeAttachmentUpload(access.userId, parsedUploadId.data),
  );
}

export async function removeAttachmentAction(
  attachmentId: string,
): Promise<OperationResult> {
  const { access } = await getCurrentUser();
  const requiredPermission = await findAttachmentDeletePermission(attachmentId);
  if (!requiredPermission) {
    return reject(ATTACHMENT_REJECTION_MESSAGES.attachmentNotFound);
  }
  if (!hasPermission(access, requiredPermission)) {
    forbidden();
  }
  return refreshOnSuccess(await removeAttachment(access.userId, attachmentId));
}
