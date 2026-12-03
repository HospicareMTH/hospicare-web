import { findUserNames } from "@/modules/access";
import { resolveProfessionalSignature } from "@/modules/catalogs";
import { guestIdSchema, lockGuestForClinicalChange } from "@/modules/guests";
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
  type OperationResult,
  type RejectedOperation,
  reject,
  SUCCESS,
} from "@/platform/operation-result";

import {
  annulMedicalOrderRecord,
  findMedicalOrderGuestId,
  insertMedicalOrder,
  insertMedicalOrderClarification,
  listActiveMedicalOrderRecords,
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

// RF-IND-02 y RF-IND-03: la firma y el límite de edición los fija el sistema al registrarla.
export async function registerMedicalOrder(
  actorUserId: string,
  guestId: string,
  text: string,
): Promise<OperationResult> {
  const [signature, editWindow] = await Promise.all([
    resolveProfessionalSignature(actorUserId),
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
      signature,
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
