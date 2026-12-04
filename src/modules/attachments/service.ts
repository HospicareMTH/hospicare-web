import { randomUUID } from "node:crypto";

import { describeRecordAuthor } from "@/components/shared/record-author";
import { findUserNames, type Permission } from "@/modules/access";
import { recordDocumentAccess } from "@/modules/audit";
import {
  filterActiveInterviewIds,
  lockInterviewForAttachment,
} from "@/modules/admissions";
import {
  findPhysicalEvaluationGuestId,
  listPhysicalEvaluationGuestIds,
} from "@/modules/evaluations";
import {
  listActiveGuestIds,
  lockGuestForClinicalChange,
  lockInterviewGuestClosure,
} from "@/modules/guests";
import {
  type DatabaseTransaction,
  runInTransactionAs,
} from "@/platform/database/client";
import { formatDate } from "@/platform/dates";
import {
  createAttachmentDownloadUrl,
  createAttachmentUploadUrl,
  findAttachmentSize,
  readAttachmentObject,
} from "@/platform/object-storage";
import {
  type OperationResult,
  reject,
  type RejectedOperation,
  SUCCESS,
} from "@/platform/operation-result";

import {
  findAttachmentRecord,
  findAttachmentUploadRecord,
  insertAttachmentUploads,
  listActiveAttachmentTargets,
  listAttachmentRecordsOfTarget,
  listAttachmentRecordsOfTargetOldestFirst,
  listAttachmentTargetsByIds,
  lockAttachmentRecord,
  lockAttachmentUploadRecord,
  markAttachmentRemoved,
  registerUploadedAttachment,
} from "./repository";
import {
  ATTACHMENT_TARGET_LABELS,
  type AttachmentFile,
  attachmentIdSchema,
  type AttachmentPrintKind,
  type AttachmentTarget,
  type AttachmentTargetKind,
  findPrintKind,
  formatFileSize,
  labelContentType,
  opensInBrowser,
  toAttachmentTarget,
  toTargetColumns,
} from "./schemas";
import type { AttachmentContentType } from "./tables";

const UPLOAD_LINK_EXPIRATION_SECONDS = 10 * 60;
const MILLISECONDS_PER_SECOND = 1000;
const OBJECT_KEY_PREFIX = "adjuntos";
const OPEN_LINK_EXPIRATION_SECONDS = 60;

export const ATTACHMENT_OPENED_ACTION = "attachment.opened";
const ATTACHMENT_RESOURCE = "attachment";

export type AttachmentOperation = "view" | "create" | "delete";

// RN-14: cada registro de destino tiene sus propios permisos de ver, subir y eliminar adjuntos.
const TARGET_PERMISSIONS = {
  admissionInterview: {
    view: "admissions.attachments.view",
    create: "admissions.attachments.create",
    delete: "admissions.attachments.delete",
  },
  physicalEvaluation: {
    view: "guests.physical_evaluation_attachments.view",
    create: "guests.physical_evaluation_attachments.create",
    delete: "guests.physical_evaluation_attachments.delete",
  },
} as const satisfies Record<
  AttachmentTargetKind,
  Record<AttachmentOperation, Permission>
>;

export function findTargetPermission(
  kind: AttachmentTargetKind,
  operation: AttachmentOperation,
): Permission {
  return TARGET_PERMISSIONS[kind][operation];
}

export const ATTACHMENT_VIEW_PERMISSIONS: readonly Permission[] = Object.values(
  TARGET_PERMISSIONS,
).map((permissions) => permissions.view);

export const ATTACHMENT_REJECTION_MESSAGES = {
  interviewNotFound:
    "No encontramos esta entrevista. Volvé a Admisiones y buscala de nuevo.",
  interviewAnnulled:
    "Esta entrevista está anulada: sus adjuntos ya no se pueden cambiar.",
  interviewClosedByEpicrisis:
    "El huésped de esta entrevista tiene una epicrisis activa: sus adjuntos ya no se pueden cambiar.",
  targetNotFound:
    "No encontramos el registro de estos adjuntos. Actualizá la pantalla.",
  physicalEvaluationNotFound:
    "No encontramos esta evaluación física de ingreso. Actualizá la pantalla.",
  uploadNotFound:
    "No encontramos este archivo entre los que elegiste. Volvé a elegirlo y subilo de nuevo.",
  attachmentNotFound:
    "No encontramos este adjunto. Actualizá la pantalla para ver la lista actual.",
  alreadyRemoved:
    "Este adjunto ya estaba eliminado. Actualizá la pantalla para ver la lista actual.",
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
async function findInterviewBlock(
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

// RF-ADJ-04 y RN-05: la evaluación física sigue a su huésped, con el mismo orden de bloqueo que evaluations.
async function findPhysicalEvaluationBlock(
  transaction: DatabaseTransaction,
  evaluationId: string,
): Promise<RejectedOperation | null> {
  const guestId = await findPhysicalEvaluationGuestId(
    transaction,
    evaluationId,
  );
  if (!guestId) {
    return reject(ATTACHMENT_REJECTION_MESSAGES.physicalEvaluationNotFound);
  }
  return lockGuestForClinicalChange(transaction, guestId);
}

function findTargetBlock(
  transaction: DatabaseTransaction,
  target: AttachmentTarget,
): Promise<RejectedOperation | null> {
  return target.kind === "admissionInterview"
    ? findInterviewBlock(transaction, target.id)
    : findPhysicalEvaluationBlock(transaction, target.id);
}

// SA-04: cada archivo recibe su propio enlace firmado, después de validar el registro.
export async function requestAttachmentUploads(
  actorUserId: string,
  target: AttachmentTarget,
  files: readonly AttachmentFile[],
): Promise<RequestUploadsResult> {
  const expiresAt = new Date(
    Date.now() + UPLOAD_LINK_EXPIRATION_SECONDS * MILLISECONDS_PER_SECOND,
  );
  const saved = await runInTransactionAs(actorUserId, async (transaction) => {
    const block = await findTargetBlock(transaction, target);
    if (block) {
      return block;
    }
    const uploads = await insertAttachmentUploads(
      transaction,
      files.map((file) => ({
        ...file,
        ...toTargetColumns(target),
        objectKey: `${OBJECT_KEY_PREFIX}/${randomUUID()}`,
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
    const target = saved ? toAttachmentTarget(saved) : null;
    if (!saved || !target) {
      return reject(ATTACHMENT_REJECTION_MESSAGES.uploadNotFound);
    }
    if (saved.completedAt) {
      return SUCCESS;
    }
    const block = await findTargetBlock(transaction, target);
    if (block) {
      return block;
    }
    await registerUploadedAttachment(transaction, saved, new Date());
    return SUCCESS;
  });
}

export async function listAttachmentsOfTarget(
  target: AttachmentTarget,
): Promise<AttachmentView[]> {
  const records = await listAttachmentRecordsOfTarget(target);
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

export type AnnexPrint = {
  id: string;
  fileName: string;
  caption: string;
  selectionLabel: string;
  kind: AttachmentPrintKind;
  readFile: () => Promise<Uint8Array>;
};

async function listAnnexPrintsOfTarget(
  target: AttachmentTarget,
): Promise<AnnexPrint[]> {
  const records = await listAttachmentRecordsOfTargetOldestFirst(target);
  const userNames = await findUserNames(
    records.flatMap((record) =>
      record.uploadedByUserId ? [record.uploadedByUserId] : [],
    ),
  );
  return records.map((record) => {
    const uploadedByName = record.uploadedByUserId
      ? (userNames.get(record.uploadedByUserId) ?? null)
      : null;
    const origin = `${record.fileName} · ${ATTACHMENT_TARGET_LABELS[target.kind]} · Subido el ${formatDate(record.uploadedAt)}`;
    return {
      id: record.id,
      fileName: record.fileName,
      caption: `${origin} por ${describeRecordAuthor(uploadedByName)}`,
      selectionLabel: origin,
      kind: findPrintKind(record.contentType),
      readFile: () => readAttachmentObject(record.objectKey),
    };
  });
}

// RF-DOC-05: solo los vigentes; primero los de la entrevista, después los de la evaluación física.
export async function listAnnexPrints({
  admissionInterviewId,
  physicalEvaluationId,
}: {
  admissionInterviewId: string | null;
  physicalEvaluationId: string | null;
}): Promise<AnnexPrint[]> {
  const targets: AttachmentTarget[] = [];
  if (admissionInterviewId) {
    targets.push({ kind: "admissionInterview", id: admissionInterviewId });
  }
  if (physicalEvaluationId) {
    targets.push({ kind: "physicalEvaluation", id: physicalEvaluationId });
  }
  const annexesByTarget = await Promise.all(
    targets.map(listAnnexPrintsOfTarget),
  );
  return annexesByTarget.flat();
}

export type AttachmentToOpen = {
  id: string;
  objectKey: string;
  fileName: string;
  contentType: AttachmentContentType;
  requiredPermission: Permission;
};

// RF-ADJ-03: un adjunto eliminado quedó desvinculado y ya no se abre desde la aplicación.
export async function findAttachmentToOpen(
  candidateId: string,
): Promise<AttachmentToOpen | null> {
  const parsedId = attachmentIdSchema.safeParse(candidateId);
  if (!parsedId.success) {
    return null;
  }
  const record = await findAttachmentRecord(parsedId.data);
  const target = record ? toAttachmentTarget(record) : null;
  if (!record || !target || record.removedAt) {
    return null;
  }
  return {
    id: record.id,
    objectKey: record.objectKey,
    fileName: record.fileName,
    contentType: record.contentType,
    requiredPermission: findTargetPermission(target.kind, "view"),
  };
}

// SA-03: enlace firmado de 60 segundos, emitido recién después de validar sesión y permiso.
export function createAttachmentOpenUrl(
  attachment: AttachmentToOpen,
): Promise<string> {
  return createAttachmentDownloadUrl({
    objectKey: attachment.objectKey,
    fileName: attachment.fileName,
    disposition: opensInBrowser(attachment.contentType)
      ? "inline"
      : "attachment",
    expiresInSeconds: OPEN_LINK_EXPIRATION_SECONDS,
  });
}

// RF-ADJ-05 y SA-03: cada apertura queda en el registro de actividad.
export function recordAttachmentOpen(
  actorUserId: string,
  attachmentId: string,
  client: { ipAddress: string | null; userAgent: string | null },
): Promise<void> {
  return recordDocumentAccess({
    action: ATTACHMENT_OPENED_ACTION,
    resource: ATTACHMENT_RESOURCE,
    resourceId: attachmentId,
    actorUserId,
    ...client,
  });
}

// Incluye los adjuntos eliminados: su actividad sigue en el registro.
export async function findAttachmentTargetKinds(
  candidateIds: readonly string[],
): Promise<ReadonlyMap<string, AttachmentTargetKind>> {
  const attachmentIds = candidateIds.filter(
    (candidateId) => attachmentIdSchema.safeParse(candidateId).success,
  );
  const records = await listAttachmentTargetsByIds([...new Set(attachmentIds)]);
  return new Map(
    records.flatMap((record) => {
      const target = toAttachmentTarget(record);
      return target ? [[record.id, target.kind] as const] : [];
    }),
  );
}

// RF-ADJ-03 y RN-14: eliminar exige el permiso propio del registro al que pertenece el adjunto.
export async function findAttachmentTarget(
  candidateId: string,
): Promise<AttachmentTarget | null> {
  const parsedId = attachmentIdSchema.safeParse(candidateId);
  if (!parsedId.success) {
    return null;
  }
  const record = await findAttachmentRecord(parsedId.data);
  return record ? toAttachmentTarget(record) : null;
}

// SA-04: registrar una carga exige el permiso de subir del registro al que va el archivo.
export async function findUploadTarget(
  candidateId: string,
): Promise<AttachmentTarget | null> {
  const parsedId = attachmentIdSchema.safeParse(candidateId);
  if (!parsedId.success) {
    return null;
  }
  const upload = await findAttachmentUploadRecord(parsedId.data);
  return upload ? toAttachmentTarget(upload) : null;
}

// RF-ADJ-03 y SA-02: eliminar solo desvincula; el archivo se conserva en el almacenamiento.
export function removeAttachment(
  actorUserId: string,
  attachmentId: string,
): Promise<OperationResult> {
  return runInTransactionAs(actorUserId, async (transaction) => {
    const record = await lockAttachmentRecord(transaction, attachmentId);
    const target = record ? toAttachmentTarget(record) : null;
    if (!record || !target) {
      return reject(ATTACHMENT_REJECTION_MESSAGES.attachmentNotFound);
    }
    if (record.removedAt) {
      return reject(ATTACHMENT_REJECTION_MESSAGES.alreadyRemoved);
    }
    const block = await findTargetBlock(transaction, target);
    if (block) {
      return block;
    }
    await markAttachmentRemoved(
      transaction,
      attachmentId,
      actorUserId,
      new Date(),
    );
    return SUCCESS;
  });
}

export type AttachmentsReport = {
  interviewAttachmentCount: number;
  physicalEvaluationAttachmentCount: number;
};

// RF-DAS-02 y 7.2: adjuntos vigentes, sin los de entrevistas anuladas ni los de huéspedes anulados.
export async function getAttachmentsReport(): Promise<AttachmentsReport> {
  const targets = await listActiveAttachmentTargets();
  const interviewIds = targets.flatMap(({ admissionInterviewId }) =>
    admissionInterviewId ? [admissionInterviewId] : [],
  );
  const evaluationIds = targets.flatMap(({ physicalEvaluationId }) =>
    physicalEvaluationId ? [physicalEvaluationId] : [],
  );
  const [activeInterviewIds, evaluationGuestIds, activeGuestIds] =
    await Promise.all([
      filterActiveInterviewIds([...new Set(interviewIds)]),
      listPhysicalEvaluationGuestIds([...new Set(evaluationIds)]),
      listActiveGuestIds(),
    ]);
  const activeInterviews = new Set(activeInterviewIds);
  const activeGuests = new Set(activeGuestIds);
  const isOfActiveGuest = (evaluationId: string) => {
    const guestId = evaluationGuestIds.get(evaluationId);
    return guestId !== undefined && activeGuests.has(guestId);
  };
  return {
    interviewAttachmentCount: interviewIds.filter((interviewId) =>
      activeInterviews.has(interviewId),
    ).length,
    physicalEvaluationAttachmentCount:
      evaluationIds.filter(isOfActiveGuest).length,
  };
}
