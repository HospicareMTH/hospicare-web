import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";

import {
  type DatabaseTransaction,
  getDatabase,
} from "@/platform/database/client";

import { medicalOrderClarifications, medicalOrders } from "./tables";

export type MedicalOrderRecord = typeof medicalOrders.$inferSelect;

export type MedicalOrderClarificationRecord =
  typeof medicalOrderClarifications.$inferSelect;

export async function insertMedicalOrder(
  transaction: DatabaseTransaction,
  values: {
    guestId: string;
    authorUserId: string;
    signature: string;
    text: string;
    registeredAt: Date;
    editableUntil: Date;
  },
): Promise<void> {
  await transaction.insert(medicalOrders).values({
    guestId: values.guestId,
    authorUserId: values.authorUserId,
    signature: values.signature,
    text: values.text,
    createdAt: values.registeredAt,
    updatedAt: values.registeredAt,
    editableUntil: values.editableUntil,
  });
}

export function listActiveMedicalOrderRecords(
  guestId: string,
): Promise<MedicalOrderRecord[]> {
  return getDatabase()
    .select()
    .from(medicalOrders)
    .where(
      and(eq(medicalOrders.guestId, guestId), isNull(medicalOrders.annulledAt)),
    )
    .orderBy(desc(medicalOrders.createdAt), desc(medicalOrders.id));
}

export function listMedicalOrderClarificationRecords(
  medicalOrderIds: readonly string[],
): Promise<MedicalOrderClarificationRecord[]> {
  if (medicalOrderIds.length === 0) {
    return Promise.resolve([]);
  }
  return getDatabase()
    .select()
    .from(medicalOrderClarifications)
    .where(
      inArray(medicalOrderClarifications.medicalOrderId, [...medicalOrderIds]),
    )
    .orderBy(
      asc(medicalOrderClarifications.createdAt),
      asc(medicalOrderClarifications.id),
    );
}
