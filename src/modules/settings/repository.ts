import { eq, sql } from "drizzle-orm";

import {
  type DatabaseTransaction,
  getDatabase,
} from "@/platform/database/client";

import type { EditWindow } from "./schemas";
import {
  type EditWindowSettingKey,
  LAST_CLINICAL_RECORD_NUMBER_KEY,
  MEDICAL_ORDER_TEMPLATE_KEY,
  systemSettings,
} from "./tables";

export type SystemSettingRecord = {
  value: unknown;
  updatedByUserId: string | null;
  updatedAt: Date;
};

const byLastClinicalRecordNumber = eq(
  systemSettings.key,
  LAST_CLINICAL_RECORD_NUMBER_KEY,
);

export async function findLastClinicalRecordNumberRecord(): Promise<SystemSettingRecord | null> {
  const [record] = await getDatabase()
    .select({
      value: systemSettings.value,
      updatedByUserId: systemSettings.updatedByUserId,
      updatedAt: systemSettings.updatedAt,
    })
    .from(systemSettings)
    .where(byLastClinicalRecordNumber);
  return record ?? null;
}

export async function lockLastClinicalRecordNumberValue(
  transaction: DatabaseTransaction,
): Promise<unknown> {
  const [record] = await transaction
    .select({ value: systemSettings.value })
    .from(systemSettings)
    .where(byLastClinicalRecordNumber)
    .for("update");
  return record?.value;
}

export async function saveAssignedClinicalRecordNumberValue(
  transaction: DatabaseTransaction,
  value: number,
): Promise<void> {
  // El trigger de auditoría omite este cambio: el número consta en la entrada del huésped creado.
  await transaction.execute(
    sql`select set_config('hospicare.audit_context', 'clinical_record_number_assignment', true)`,
  );
  await transaction
    .update(systemSettings)
    .set({ value })
    .where(byLastClinicalRecordNumber);
}

export async function saveLastClinicalRecordNumberValue(
  transaction: DatabaseTransaction,
  value: number,
  actorUserId: string,
): Promise<void> {
  await transaction
    .update(systemSettings)
    .set({ value, updatedByUserId: actorUserId, updatedAt: new Date() })
    .where(byLastClinicalRecordNumber);
}

export async function findEditWindowRecord(
  key: EditWindowSettingKey,
): Promise<SystemSettingRecord | null> {
  const [record] = await getDatabase()
    .select({
      value: systemSettings.value,
      updatedByUserId: systemSettings.updatedByUserId,
      updatedAt: systemSettings.updatedAt,
    })
    .from(systemSettings)
    .where(eq(systemSettings.key, key));
  return record ?? null;
}

export async function lockEditWindowValue(
  transaction: DatabaseTransaction,
  key: EditWindowSettingKey,
): Promise<unknown> {
  const [record] = await transaction
    .select({ value: systemSettings.value })
    .from(systemSettings)
    .where(eq(systemSettings.key, key))
    .for("update");
  return record?.value;
}

export async function saveEditWindowValue(
  transaction: DatabaseTransaction,
  key: EditWindowSettingKey,
  value: EditWindow,
  actorUserId: string,
): Promise<void> {
  await transaction
    .update(systemSettings)
    .set({ value, updatedByUserId: actorUserId, updatedAt: new Date() })
    .where(eq(systemSettings.key, key));
}

const byMedicalOrderTemplate = eq(
  systemSettings.key,
  MEDICAL_ORDER_TEMPLATE_KEY,
);

export async function findMedicalOrderTemplateRecord(): Promise<SystemSettingRecord | null> {
  const [record] = await getDatabase()
    .select({
      value: systemSettings.value,
      updatedByUserId: systemSettings.updatedByUserId,
      updatedAt: systemSettings.updatedAt,
    })
    .from(systemSettings)
    .where(byMedicalOrderTemplate);
  return record ?? null;
}

export async function lockMedicalOrderTemplateRecord(
  transaction: DatabaseTransaction,
): Promise<{ value: unknown; updatedAt: Date } | null> {
  const [record] = await transaction
    .select({
      value: systemSettings.value,
      updatedAt: systemSettings.updatedAt,
    })
    .from(systemSettings)
    .where(byMedicalOrderTemplate)
    .for("update");
  return record ?? null;
}

export async function saveMedicalOrderTemplateValue(
  transaction: DatabaseTransaction,
  template: string,
  actorUserId: string,
): Promise<void> {
  await transaction
    .update(systemSettings)
    .set({
      value: template,
      updatedByUserId: actorUserId,
      updatedAt: new Date(),
    })
    .where(byMedicalOrderTemplate);
}
