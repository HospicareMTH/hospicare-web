import { findUserNames } from "@/modules/access";
import { resolveProfessionalSignature } from "@/modules/catalogs";
import { guestIdSchema, lockGuestForClinicalChange } from "@/modules/guests";
import {
  computeEditableUntil,
  getMedicalOrderEditWindow,
} from "@/modules/settings";
import { runInTransactionAs } from "@/platform/database/client";
import { type OperationResult, SUCCESS } from "@/platform/operation-result";

import {
  insertMedicalOrder,
  listActiveMedicalOrderRecords,
  listMedicalOrderClarificationRecords,
} from "./repository";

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
    version: record.updatedAt.toISOString(),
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
