import { randomUUID } from "node:crypto";

import { findUserNames } from "@/modules/access";
import { lockInterviewForAttachment } from "@/modules/admissions";
import { lockInterviewGuestClosure } from "@/modules/guests";
import {
  type DatabaseTransaction,
  runInTransactionAs,
} from "@/platform/database/client";
import {
  createAttachmentUploadUrl,
  findAttachmentSize,
} from "@/platform/object-storage";
import {
  type OperationResult,
  reject,
  type RejectedOperation,
  SUCCESS,
} from "@/platform/operation-result";

import {
  findAttachmentUploadRecord,
  insertAttachmentUploads,
  listInterviewAttachmentRecords,
  lockAttachmentUploadRecord,
  registerUploadedAttachment,
} from "./repository";
import {
  type AttachmentFile,
  formatFileSize,
  labelContentType,
} from "./schemas";
import type { AttachmentContentType } from "./tables";

const UPLOAD_LINK_EXPIRATION_SECONDS = 10 * 60;
const MILLISECONDS_PER_SECOND = 1000;
const OBJECT_KEY_PREFIX = "adjuntos";

export const ATTACHMENT_REJECTION_MESSAGES = {
  interviewNotFound:
    "No encontramos esta entrevista. Volvé a Admisiones y buscala de nuevo.",
  interviewAnnulled:
    "Esta entrevista está anulada: sus adjuntos ya no se pueden cambiar.",
  interviewClosedByEpicrisis:
    "El huésped de esta entrevista tiene una epicrisis activa: sus adjuntos ya no se pueden cambiar.",
  uploadNotFound:
    "No encontramos este archivo entre los que elegiste. Volvé a elegirlo y subilo de nuevo.",
} as const;

function describeFileNotReceived(fileName: string): string {
  return `${fileName}: no llegó el archivo. Volvé a subirlo.`;
}

function describeFileSizeMismatch(fileName: string): string {
  return `${fileName}: el archivo que llegó no coincide con el que elegiste. Volvé a subirlo.`;
}

export type PreparedUpload = {
  uploadId: string;
  fileName: string;
  contentType: AttachmentContentType;
  uploadUrl: string;
};

export type RequestUploadsResult =
  { status: "success"; uploads: PreparedUpload[] } | RejectedOperation;

export type AttachmentView = {
  id: string;
  fileName: string;
  typeLabel: string;
  sizeLabel: string;
  uploadedByName: string | null;
  uploadedAt: Date;
};

// RF-ADJ-04 y RN-05: por qué no se pueden cambiar los adjuntos de la entrevista, o null si se puede.
async function findInterviewAttachmentBlock(
  transaction: DatabaseTransaction,
  interviewId: string,
): Promise<RejectedOperation | null> {
  const interview = await lockInterviewForAttachment(transaction, interviewId);
  if (!interview) {
    return reject(ATTACHMENT_REJECTION_MESSAGES.interviewNotFound);
  }
  if (interview.isAnnulled) {
    return reject(ATTACHMENT_REJECTION_MESSAGES.interviewAnnulled);
  }
  if (await lockInterviewGuestClosure(transaction, interviewId)) {
    return reject(ATTACHMENT_REJECTION_MESSAGES.interviewClosedByEpicrisis);
  }
  return null;
}

// SA-04: cada archivo recibe su propio enlace firmado, después de validar el registro.
export async function requestInterviewAttachmentUploads(
  actorUserId: string,
  interviewId: string,
  files: readonly AttachmentFile[],
): Promise<RequestUploadsResult> {
  const expiresAt = new Date(
    Date.now() + UPLOAD_LINK_EXPIRATION_SECONDS * MILLISECONDS_PER_SECOND,
  );
  const saved = await runInTransactionAs(actorUserId, async (transaction) => {
    const block = await findInterviewAttachmentBlock(transaction, interviewId);
    if (block) {
      return block;
    }
    const uploads = await insertAttachmentUploads(
      transaction,
      files.map((file) => ({
        ...file,
        objectKey: `${OBJECT_KEY_PREFIX}/${randomUUID()}`,
        admissionInterviewId: interviewId,
        requestedByUserId: actorUserId,
        expiresAt,
      })),
    );
    return { status: "success" as const, uploads };
  });
  if (saved.status === "rejected") {
    return saved;
  }
  const uploads = await Promise.all(
    saved.uploads.map(async (upload) => ({
      uploadId: upload.id,
      fileName: upload.fileName,
      contentType: upload.contentType,
      uploadUrl: await createAttachmentUploadUrl({
        objectKey: upload.objectKey,
        contentType: upload.contentType,
        sizeBytes: upload.sizeBytes,
        expiresInSeconds: UPLOAD_LINK_EXPIRATION_SECONDS,
      }),
    })),
  );
  return { status: "success", uploads };
}

// RF-ADJ-04: el adjunto se registra recién cuando el archivo llegó con el tamaño declarado.
export async function completeAttachmentUpload(
  actorUserId: string,
  uploadId: string,
): Promise<OperationResult> {
  const upload = await findAttachmentUploadRecord(uploadId);
  if (!upload || upload.requestedByUserId !== actorUserId) {
    return reject(ATTACHMENT_REJECTION_MESSAGES.uploadNotFound);
  }
  if (upload.completedAt) {
    return SUCCESS;
  }
  const receivedSize = await findAttachmentSize(upload.objectKey);
  if (receivedSize === null) {
    return reject(describeFileNotReceived(upload.fileName));
  }
  if (receivedSize !== upload.sizeBytes) {
    return reject(describeFileSizeMismatch(upload.fileName));
  }
  return runInTransactionAs(actorUserId, async (transaction) => {
    const saved = await lockAttachmentUploadRecord(transaction, uploadId);
    if (!saved?.admissionInterviewId) {
      return reject(ATTACHMENT_REJECTION_MESSAGES.uploadNotFound);
    }
    if (saved.completedAt) {
      return SUCCESS;
    }
    const block = await findInterviewAttachmentBlock(
      transaction,
      saved.admissionInterviewId,
    );
    if (block) {
      return block;
    }
    await registerUploadedAttachment(transaction, saved, new Date());
    return SUCCESS;
  });
}

export async function listInterviewAttachments(
  interviewId: string,
): Promise<AttachmentView[]> {
  const records = await listInterviewAttachmentRecords(interviewId);
  const userNames = await findUserNames(
    records.flatMap((record) =>
      record.uploadedByUserId ? [record.uploadedByUserId] : [],
    ),
  );
  return records.map((record) => ({
    id: record.id,
    fileName: record.fileName,
    typeLabel: labelContentType(record.contentType),
    sizeLabel: formatFileSize(record.sizeBytes),
    uploadedByName: record.uploadedByUserId
      ? (userNames.get(record.uploadedByUserId) ?? null)
      : null,
    uploadedAt: record.uploadedAt,
  }));
}
