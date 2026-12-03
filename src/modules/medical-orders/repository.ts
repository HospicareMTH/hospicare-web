import { and, asc, count, desc, eq, gte, inArray, isNull } from "drizzle-orm";

import {
  type DatabaseTransaction,
  getDatabase,
} from "@/platform/database/client";
import { toBusinessDateSql } from "@/platform/database/business-date";
import type { DailyCount } from "@/platform/dates";

import { medicalOrderClarifications, medicalOrders } from "./tables";

export type MedicalOrderRecord = typeof medicalOrders.$inferSelect;

export type MedicalOrderClarificationRecord =
  typeof medicalOrderClarifications.$inferSelect;

export function countActiveMedicalOrdersByBusinessDay(
  windowStart: Date,
  guestIds: readonly string[],
): Promise<DailyCount[]> {
  const businessDate = toBusinessDateSql(medicalOrders.createdAt);
  return getDatabase()
    .select({ date: businessDate, count: count() })
    .from(medicalOrders)
    .where(
      and(
        isNull(medicalOrders.annulledAt),
        gte(medicalOrders.createdAt, windowStart),
        inArray(medicalOrders.guestId, [...guestIds]),
      ),
    )
    .groupBy(businessDate);
}

export async function countActiveMedicalOrdersSince(
  windowStart: Date,
  guestIds: readonly string[],
): Promise<number> {
  const [counts] = await getDatabase()
    .select({ total: count() })
    .from(medicalOrders)
    .where(
      and(
        isNull(medicalOrders.annulledAt),
        gte(medicalOrders.createdAt, windowStart),
        inArray(medicalOrders.guestId, [...guestIds]),
      ),
    );
  return counts?.total ?? 0;
}

export async function insertMedicalOrder(
  transaction: DatabaseTransaction,
  values: {
    guestId: string;
    authorUserId: string;
    signature: string;
    signerName: string;
    signerLicenseNumber: string | null;
    text: string;
    registeredAt: Date;
    editableUntil: Date;
  },
): Promise<void> {
  await transaction.insert(medicalOrders).values({
    guestId: values.guestId,
    authorUserId: values.authorUserId,
    signature: values.signature,
    signerName: values.signerName,
    signerLicenseNumber: values.signerLicenseNumber,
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

export async function findMedicalOrderGuestId(
  medicalOrderId: string,
): Promise<string | null> {
  const [medicalOrder] = await getDatabase()
    .select({ guestId: medicalOrders.guestId })
    .from(medicalOrders)
    .where(eq(medicalOrders.id, medicalOrderId));
  return medicalOrder?.guestId ?? null;
}

export async function lockMedicalOrderRecord(
  transaction: DatabaseTransaction,
  medicalOrderId: string,
): Promise<MedicalOrderRecord | null> {
  const [medicalOrder] = await transaction
    .select()
    .from(medicalOrders)
    .where(eq(medicalOrders.id, medicalOrderId))
    .for("update");
  return medicalOrder ?? null;
}

export async function updateMedicalOrderText(
  transaction: DatabaseTransaction,
  medicalOrderId: string,
  text: string,
  updatedAt: Date,
): Promise<void> {
  await transaction
    .update(medicalOrders)
    .set({ text, updatedAt })
    .where(eq(medicalOrders.id, medicalOrderId));
}

export async function annulMedicalOrderRecord(
  transaction: DatabaseTransaction,
  medicalOrderId: string,
  reason: string,
  annulledAt: Date,
): Promise<void> {
  await transaction
    .update(medicalOrders)
    .set({ annulledAt, annulmentReason: reason })
    .where(eq(medicalOrders.id, medicalOrderId));
}

export async function insertMedicalOrderClarification(
  transaction: DatabaseTransaction,
  values: {
    medicalOrderId: string;
    authorUserId: string;
    signature: string;
    text: string;
    createdAt: Date;
  },
): Promise<void> {
  await transaction.insert(medicalOrderClarifications).values(values);
}

export async function findMedicalOrderRecord(
  medicalOrderId: string,
): Promise<MedicalOrderRecord | null> {
  const [medicalOrder] = await getDatabase()
    .select()
    .from(medicalOrders)
    .where(eq(medicalOrders.id, medicalOrderId));
  return medicalOrder ?? null;
}

export function listAllMedicalOrderRecordsOldestFirst(
  guestId: string,
): Promise<MedicalOrderRecord[]> {
  return getDatabase()
    .select()
    .from(medicalOrders)
    .where(eq(medicalOrders.guestId, guestId))
    .orderBy(asc(medicalOrders.createdAt), asc(medicalOrders.id));
}
