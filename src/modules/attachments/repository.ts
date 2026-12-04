import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";

import {
  type DatabaseTransaction,
  getDatabase,
} from "@/platform/database/client";

import {
  type AttachmentFile,
  type AttachmentTarget,
  type AttachmentTargetColumns,
} from "./schemas";
import { attachments, attachmentUploads } from "./tables";

export type AttachmentUploadRecord = typeof attachmentUploads.$inferSelect;

export type AttachmentRecord = typeof attachments.$inferSelect;

export type NewAttachmentUpload = AttachmentFile &
  AttachmentTargetColumns & {
    objectKey: string;
    requestedByUserId: string;
    expiresAt: Date;
  };

export async function insertAttachmentUploads(
  transaction: DatabaseTransaction,
  uploads: readonly NewAttachmentUpload[],
): Promise<AttachmentUploadRecord[]> {
  return transaction
    .insert(attachmentUploads)
    .values([...uploads])
    .returning();
}

export async function lockAttachmentUploadRecord(
  transaction: DatabaseTransaction,
  uploadId: string,
): Promise<AttachmentUploadRecord | null> {
  const [upload] = await transaction
    .select()
    .from(attachmentUploads)
    .where(eq(attachmentUploads.id, uploadId))
    .for("update");
  return upload ?? null;
}

export async function findAttachmentUploadRecord(
  uploadId: string,
): Promise<AttachmentUploadRecord | null> {
  const [upload] = await getDatabase()
    .select()
    .from(attachmentUploads)
    .where(eq(attachmentUploads.id, uploadId));
  return upload ?? null;
}

export async function registerUploadedAttachment(
  transaction: DatabaseTransaction,
  upload: AttachmentUploadRecord,
  completedAt: Date,
): Promise<void> {
  await transaction.insert(attachments).values({
    objectKey: upload.objectKey,
    fileName: upload.fileName,
    contentType: upload.contentType,
    sizeBytes: upload.sizeBytes,
    admissionInterviewId: upload.admissionInterviewId,
    physicalEvaluationId: upload.physicalEvaluationId,
    uploadedByUserId: upload.requestedByUserId,
    uploadedAt: completedAt,
  });
  await transaction
    .update(attachmentUploads)
    .set({ completedAt })
    .where(eq(attachmentUploads.id, upload.id));
}

export async function findAttachmentRecord(
  attachmentId: string,
): Promise<AttachmentRecord | null> {
  const [attachment] = await getDatabase()
    .select()
    .from(attachments)
    .where(eq(attachments.id, attachmentId));
  return attachment ?? null;
}

export async function lockAttachmentRecord(
  transaction: DatabaseTransaction,
  attachmentId: string,
): Promise<AttachmentRecord | null> {
  const [attachment] = await transaction
    .select()
    .from(attachments)
    .where(eq(attachments.id, attachmentId))
    .for("update");
  return attachment ?? null;
}

export async function markAttachmentRemoved(
  transaction: DatabaseTransaction,
  attachmentId: string,
  removedByUserId: string,
  removedAt: Date,
): Promise<void> {
  await transaction
    .update(attachments)
    .set({ removedAt, removedByUserId })
    .where(eq(attachments.id, attachmentId));
}

export function listAttachmentTargetsByIds(
  attachmentIds: readonly string[],
): Promise<(AttachmentTargetColumns & { id: string })[]> {
  if (attachmentIds.length === 0) {
    return Promise.resolve([]);
  }
  return getDatabase()
    .select({
      id: attachments.id,
      admissionInterviewId: attachments.admissionInterviewId,
      physicalEvaluationId: attachments.physicalEvaluationId,
    })
    .from(attachments)
    .where(inArray(attachments.id, [...attachmentIds]));
}

export function listActiveAttachmentTargets(): Promise<
  AttachmentTargetColumns[]
> {
  return getDatabase()
    .select({
      admissionInterviewId: attachments.admissionInterviewId,
      physicalEvaluationId: attachments.physicalEvaluationId,
    })
    .from(attachments)
    .where(isNull(attachments.removedAt));
}

function isActiveAttachmentOf(target: AttachmentTarget) {
  const targetColumn =
    target.kind === "admissionInterview"
      ? attachments.admissionInterviewId
      : attachments.physicalEvaluationId;
  return and(eq(targetColumn, target.id), isNull(attachments.removedAt));
}

export function listAttachmentRecordsOfTarget(
  target: AttachmentTarget,
): Promise<AttachmentRecord[]> {
  return getDatabase()
    .select()
    .from(attachments)
    .where(isActiveAttachmentOf(target))
    .orderBy(desc(attachments.uploadedAt), desc(attachments.id));
}

export function listAttachmentRecordsOfTargetOldestFirst(
  target: AttachmentTarget,
): Promise<AttachmentRecord[]> {
  return getDatabase()
    .select()
    .from(attachments)
    .where(isActiveAttachmentOf(target))
    .orderBy(asc(attachments.uploadedAt), asc(attachments.id));
}
