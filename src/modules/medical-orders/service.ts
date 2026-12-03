import { describeRecordAuthor } from "@/components/shared/record-author";
import { findSigner, findUserNames } from "@/modules/access";
import { findLatestActionActors, recordDocumentAccess } from "@/modules/audit";
import {
  findActiveProfessionalLicenseNumber,
  resolveProfessionalSignature,
} from "@/modules/catalogs";
import {
  findGuestPrint,
  guestIdSchema,
  listActiveGuestIds,
  lockGuestForClinicalChange,
} from "@/modules/guests";
import {
  computeEditableUntil,
  getMedicalOrderEditWindow,
  isWithinEditWindow,
} from "@/modules/settings";
import {
  type DatabaseTransaction,
  runInTransactionAs,
} from "@/platform/database/client";
import {
  type DailyCount,
  getReportWindowStart,
  spreadOverReportWindow,
} from "@/platform/dates";
import {
  type OperationResult,
  type RejectedOperation,
  reject,
  SUCCESS,
} from "@/platform/operation-result";

import { medicalOrderIdSchema } from "./schemas";
import {
  annulMedicalOrderRecord,
  countActiveMedicalOrdersByBusinessDay,
  countActiveMedicalOrdersSince,
  findMedicalOrderGuestId,
  findMedicalOrderRecord,
  insertMedicalOrder,
  insertMedicalOrderClarification,
  listActiveMedicalOrderRecords,
  listAllMedicalOrderRecordsOldestFirst,
  listMedicalOrderClarificationRecords,
  lockMedicalOrderRecord,
  type MedicalOrderRecord,
  updateMedicalOrderText,
} from "./repository";

export const MEDICAL_ORDER_REJECTION_MESSAGES = {
  notAuthor: "Solo quien escribió esta indicación puede corregirla o anularla.",
  outOfWindow:
    "Ya pasó el tiempo para corregir esta indicación. Podés agregarle una nota aclaratoria.",
  notAvailable:
    "Esta indicación ya no está en el historial. Actualizá la pantalla.",
  changedMeanwhile:
    "Esta indicación cambió mientras la editabas, así que tus cambios no se guardaron. Actualizá la pantalla para ver la versión actual.",
} as const;

function toVersion(updatedAt: Date): string {
  return updatedAt.toISOString();
}

type MedicalOrderSigner = {
  signature: string;
  signerName: string;
  signerLicenseNumber: string | null;
};

// RF-IND-03, RF-DOC-07 y RN-08: la firma, el nombre y la matrícula quedan fijos al registrarla.
async function resolveMedicalOrderSigner(
  actorUserId: string,
): Promise<MedicalOrderSigner> {
  const [signature, signer] = await Promise.all([
    resolveProfessionalSignature(actorUserId),
    findSigner(actorUserId),
  ]);
  if (!signer) {
    throw new Error("No existe la persona que registra la indicación.");
  }
  return {
    signature,
    signerName: signer.name,
    signerLicenseNumber: await findActiveProfessionalLicenseNumber(
      signer.email,
    ),
  };
}

// RF-IND-02 y RF-IND-03: la firma y el límite de edición los fija el sistema al registrarla.
export async function registerMedicalOrder(
  actorUserId: string,
  guestId: string,
  text: string,
): Promise<OperationResult> {
  const [signer, editWindow] = await Promise.all([
    resolveMedicalOrderSigner(actorUserId),
    getMedicalOrderEditWindow(),
  ]);
  return runInTransactionAs(actorUserId, async (transaction) => {
    const guestRejection = await lockGuestForClinicalChange(
      transaction,
      guestId,
    );
    if (guestRejection) {
      return guestRejection;
    }
    const registeredAt = new Date();
    await insertMedicalOrder(transaction, {
      guestId,
      authorUserId: actorUserId,
      ...signer,
      text,
      registeredAt,
      editableUntil: computeEditableUntil(editWindow, registeredAt),
    });
    return SUCCESS;
  });
}

type LockedMedicalOrder =
  { status: "locked"; medicalOrder: MedicalOrderRecord } | RejectedOperation;

// Bloquea primero al huésped, como al registrar, y después la indicación.
async function lockActiveMedicalOrder(
  transaction: DatabaseTransaction,
  medicalOrderId: string,
): Promise<LockedMedicalOrder> {
  const guestId = await findMedicalOrderGuestId(medicalOrderId);
  if (!guestId) {
    return reject(MEDICAL_ORDER_REJECTION_MESSAGES.notAvailable);
  }
  const guestRejection = await lockGuestForClinicalChange(transaction, guestId);
  if (guestRejection) {
    return guestRejection;
  }
  const medicalOrder = await lockMedicalOrderRecord(
    transaction,
    medicalOrderId,
  );
  if (!medicalOrder || medicalOrder.annulledAt) {
    return reject(MEDICAL_ORDER_REJECTION_MESSAGES.notAvailable);
  }
  return { status: "locked", medicalOrder };
}

// RF-IND-04, RF-IND-06, R-03 y CA-23: solo su autor y dentro de la ventana.
function findAuthorChangeRejection(
  medicalOrder: MedicalOrderRecord,
  actorUserId: string,
  now: Date,
): RejectedOperation | null {
  if (medicalOrder.authorUserId !== actorUserId) {
    return reject(MEDICAL_ORDER_REJECTION_MESSAGES.notAuthor);
  }
  if (!isWithinEditWindow(medicalOrder.editableUntil, now)) {
    return reject(MEDICAL_ORDER_REJECTION_MESSAGES.outOfWindow);
  }
  return null;
}

export function updateMedicalOrder(
  actorUserId: string,
  medicalOrderId: string,
  expectedVersion: string,
  text: string,
): Promise<OperationResult> {
  return runInTransactionAs(actorUserId, async (transaction) => {
    const locked = await lockActiveMedicalOrder(transaction, medicalOrderId);
    if (locked.status === "rejected") {
      return locked;
    }
    const now = new Date();
    const rejection = findAuthorChangeRejection(
      locked.medicalOrder,
      actorUserId,
      now,
    );
    if (rejection) {
      return rejection;
    }
    if (toVersion(locked.medicalOrder.updatedAt) !== expectedVersion) {
      return reject(MEDICAL_ORDER_REJECTION_MESSAGES.changedMeanwhile);
    }
    await updateMedicalOrderText(transaction, medicalOrderId, text, now);
    return SUCCESS;
  });
}

export function annulMedicalOrder(
  actorUserId: string,
  medicalOrderId: string,
  reason: string,
): Promise<OperationResult> {
  return runInTransactionAs(actorUserId, async (transaction) => {
    const locked = await lockActiveMedicalOrder(transaction, medicalOrderId);
    if (locked.status === "rejected") {
      return locked;
    }
    const now = new Date();
    const rejection = findAuthorChangeRejection(
      locked.medicalOrder,
      actorUserId,
      now,
    );
    if (rejection) {
      return rejection;
    }
    await annulMedicalOrderRecord(transaction, medicalOrderId, reason, now);
    return SUCCESS;
  });
}

// RF-IND-05: cualquiera con permiso de crear indicaciones, también fuera de la ventana.
export async function addMedicalOrderClarification(
  actorUserId: string,
  medicalOrderId: string,
  text: string,
): Promise<OperationResult> {
  const signature = await resolveProfessionalSignature(actorUserId);
  return runInTransactionAs(actorUserId, async (transaction) => {
    const locked = await lockActiveMedicalOrder(transaction, medicalOrderId);
    if (locked.status === "rejected") {
      return locked;
    }
    await insertMedicalOrderClarification(transaction, {
      medicalOrderId,
      authorUserId: actorUserId,
      signature,
      text,
      createdAt: new Date(),
    });
    return SUCCESS;
  });
}

export type MedicalOrderClarificationView = {
  id: string;
  authorName: string | null;
  signature: string;
  text: string;
  createdAt: Date;
};

export type MedicalOrderView = {
  id: string;
  version: string;
  authorUserId: string | null;
  authorName: string | null;
  signature: string;
  text: string;
  registeredAt: Date;
  updatedAt: Date;
  editableUntil: Date;
  clarifications: MedicalOrderClarificationView[];
};

function nameOf(
  userNames: ReadonlyMap<string, string>,
  userId: string | null,
): string | null {
  return userId ? (userNames.get(userId) ?? null) : null;
}

// RF-IND-01: las vigentes, de la más reciente a la más antigua, con sus notas.
export async function listMedicalOrders(
  candidateGuestId: string,
): Promise<MedicalOrderView[]> {
  const parsedGuestId = guestIdSchema.safeParse(candidateGuestId);
  if (!parsedGuestId.success) {
    return [];
  }
  const records = await listActiveMedicalOrderRecords(parsedGuestId.data);
  const clarifications = await listMedicalOrderClarificationRecords(
    records.map(({ id }) => id),
  );
  const userNames = await findUserNames(
    [...records, ...clarifications].flatMap(({ authorUserId }) =>
      authorUserId ? [authorUserId] : [],
    ),
  );
  return records.map((record) => ({
    id: record.id,
    version: toVersion(record.updatedAt),
    authorUserId: record.authorUserId,
    authorName: nameOf(userNames, record.authorUserId),
    signature: record.signature,
    text: record.text,
    registeredAt: record.createdAt,
    updatedAt: record.updatedAt,
    editableUntil: record.editableUntil,
    clarifications: clarifications
      .filter(({ medicalOrderId }) => medicalOrderId === record.id)
      .map((clarification) => ({
        id: clarification.id,
        authorName: nameOf(userNames, clarification.authorUserId),
        signature: clarification.signature,
        text: clarification.text,
        createdAt: clarification.createdAt,
      })),
  }));
}

export const MEDICAL_ORDER_ANNULLED_ACTION = "medical_order.annulled";
export const MEDICAL_ORDER_PRINTED_ACTION = "medical_order.printed";

export type MedicalOrderDocumentGuest = {
  firstName: string;
  lastName: string;
  fullName: string;
  clinicalRecordNumber: number;
  dni: string;
};

export type MedicalOrderDocument = {
  id: string;
  guest: MedicalOrderDocumentGuest;
  signature: string;
  signerName: string;
  signerLicenseNumber: string | null;
  text: string;
  registeredAt: Date;
  updatedAt: Date;
  editableUntil: Date;
  annulment: {
    occurredAt: Date;
    responsibleLabel: string | null;
    reason: string;
  } | null;
  clarifications: MedicalOrderClarificationView[];
};

// R-12: quien anuló sale del registro de actividad; sin entrada se omite, nunca se inventa.
function describeAnnulmentResponsible(
  medicalOrderId: string,
  annulledByUserIds: ReadonlyMap<string, string | null>,
  userNames: ReadonlyMap<string, string>,
): string | null {
  if (!annulledByUserIds.has(medicalOrderId)) {
    return null;
  }
  return describeRecordAuthor(
    nameOf(userNames, annulledByUserIds.get(medicalOrderId) ?? null),
  );
}

async function toMedicalOrderDocuments(
  records: readonly MedicalOrderRecord[],
  guest: MedicalOrderDocumentGuest,
): Promise<MedicalOrderDocument[]> {
  const annulledIds = records.flatMap(({ id, annulledAt }) =>
    annulledAt ? [id] : [],
  );
  const [clarifications, annulledByUserIds] = await Promise.all([
    listMedicalOrderClarificationRecords(records.map(({ id }) => id)),
    findLatestActionActors(MEDICAL_ORDER_ANNULLED_ACTION, annulledIds),
  ]);
  const userNames = await findUserNames(
    [
      ...clarifications.map(({ authorUserId }) => authorUserId),
      ...annulledByUserIds.values(),
    ].flatMap((userId) => (userId ? [userId] : [])),
  );
  return records.map((record) => ({
    id: record.id,
    guest,
    signature: record.signature,
    signerName: record.signerName,
    signerLicenseNumber: record.signerLicenseNumber,
    text: record.text,
    registeredAt: record.createdAt,
    updatedAt: record.updatedAt,
    editableUntil: record.editableUntil,
    annulment:
      record.annulledAt && record.annulmentReason !== null
        ? {
            occurredAt: record.annulledAt,
            responsibleLabel: describeAnnulmentResponsible(
              record.id,
              annulledByUserIds,
              userNames,
            ),
            reason: record.annulmentReason,
          }
        : null,
    clarifications: clarifications
      .filter(({ medicalOrderId }) => medicalOrderId === record.id)
      .map((clarification) => ({
        id: clarification.id,
        authorName: nameOf(userNames, clarification.authorUserId),
        signature: clarification.signature,
        text: clarification.text,
        createdAt: clarification.createdAt,
      })),
  }));
}

async function findDocumentGuest(
  guestId: string,
): Promise<MedicalOrderDocumentGuest | null> {
  const guestPrint = await findGuestPrint(guestId);
  if (!guestPrint) {
    return null;
  }
  const { firstName, lastName, fullName, clinicalRecordNumber, dni } =
    guestPrint.guest;
  return { firstName, lastName, fullName, clinicalRecordNumber, dni };
}

// RF-IND-08 y RF-DOC-07: también una indicación anulada se imprime, siempre del huésped indicado.
export async function findMedicalOrderDocument(
  candidateGuestId: string,
  candidateMedicalOrderId: string,
): Promise<MedicalOrderDocument | null> {
  const parsedMedicalOrderId = medicalOrderIdSchema.safeParse(
    candidateMedicalOrderId,
  );
  if (!parsedMedicalOrderId.success) {
    return null;
  }
  const record = await findMedicalOrderRecord(parsedMedicalOrderId.data);
  if (!record || record.guestId !== candidateGuestId) {
    return null;
  }
  const guest = await findDocumentGuest(record.guestId);
  if (!guest) {
    return null;
  }
  const [document] = await toMedicalOrderDocuments([record], guest);
  return document ?? null;
}

// RF-DOC-03 y R-12: todas, también las anuladas, de la más antigua a la más reciente.
export async function listMedicalOrderDocuments(
  guest: MedicalOrderDocumentGuest & { id: string },
): Promise<MedicalOrderDocument[]> {
  const records = await listAllMedicalOrderRecordsOldestFirst(guest.id);
  return toMedicalOrderDocuments(records, guest);
}

// RF-IND-08 y R-10: cada impresión queda en el registro de actividad.
export function recordMedicalOrderPrint(
  actorUserId: string,
  medicalOrderId: string,
  client: { ipAddress: string | null; userAgent: string | null },
): Promise<void> {
  return recordDocumentAccess({
    action: MEDICAL_ORDER_PRINTED_ACTION,
    resource: "medical_order",
    resourceId: medicalOrderId,
    actorUserId,
    ...client,
  });
}

// 7.2: indicaciones registradas en la ventana, sin anuladas ni de huéspedes anulados.
export async function countRecentMedicalOrders(
  now: Date = new Date(),
): Promise<number> {
  return countActiveMedicalOrdersSince(
    getReportWindowStart(now),
    await listActiveGuestIds(),
  );
}

// 7.2: las indicaciones de cada día de la ventana, con la misma regla que su total.
export async function countRecentMedicalOrdersByDay(
  now: Date = new Date(),
): Promise<DailyCount[]> {
  const counts = await countActiveMedicalOrdersByBusinessDay(
    getReportWindowStart(now),
    await listActiveGuestIds(),
  );
  return spreadOverReportWindow(now, counts);
}
