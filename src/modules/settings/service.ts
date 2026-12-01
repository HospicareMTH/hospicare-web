import { findUserNames } from "@/modules/access";
import {
  type DatabaseTransaction,
  runInTransactionAs,
} from "@/platform/database/client";
import {
  type ActionResult,
  type OperationResult,
  SUCCESS,
} from "@/platform/operation-result";

import {
  findEditWindowRecord,
  findLastClinicalRecordNumberRecord,
  lockEditWindowValue,
  saveEditWindowValue,
  lockLastClinicalRecordNumberValue,
  saveAssignedClinicalRecordNumberValue,
  saveLastClinicalRecordNumberValue,
} from "./repository";
import {
  describeMinimumNumber,
  type EditWindow,
  storedClinicalRecordNumberSchema,
  storedEditWindowSchema,
} from "./schemas";
import {
  DAILY_EVOLUTION_EDIT_WINDOW_KEY,
  type EditWindowSettingKey,
  EPICRISIS_EDIT_WINDOW_KEY,
} from "./tables";

export type ClinicalRecordNumberSetting = {
  lastAssignedNumber: number;
  lastModification: { modifiedAt: Date; modifiedByName: string } | null;
};

export async function getClinicalRecordNumberSetting(): Promise<ClinicalRecordNumberSetting> {
  const record = await findLastClinicalRecordNumberRecord();
  if (!record) {
    throw new Error(
      "Falta el parámetro del último número de historia clínica.",
    );
  }
  const lastAssignedNumber = storedClinicalRecordNumberSchema.parse(
    record.value,
  );
  if (!record.updatedByUserId) {
    return { lastAssignedNumber, lastModification: null };
  }
  const userNames = await findUserNames([record.updatedByUserId]);
  const modifiedByName = userNames.get(record.updatedByUserId);
  return {
    lastAssignedNumber,
    lastModification: modifiedByName
      ? { modifiedAt: record.updatedAt, modifiedByName }
      : null,
  };
}

export async function assignNextClinicalRecordNumber(
  transaction: DatabaseTransaction,
): Promise<number> {
  const lastAssignedNumber = storedClinicalRecordNumberSchema.parse(
    await lockLastClinicalRecordNumberValue(transaction),
  );
  const assignedNumber = lastAssignedNumber + 1;
  await saveAssignedClinicalRecordNumberValue(transaction, assignedNumber);
  return assignedNumber;
}

export function updateLastClinicalRecordNumber(
  actorUserId: string,
  nextValue: number,
): Promise<ActionResult> {
  return runInTransactionAs(actorUserId, async (transaction) => {
    const lastAssignedNumber = storedClinicalRecordNumberSchema.parse(
      await lockLastClinicalRecordNumberValue(transaction),
    );
    if (nextValue < lastAssignedNumber) {
      return {
        status: "invalid",
        fieldErrors: {
          lastClinicalRecordNumber: [describeMinimumNumber(lastAssignedNumber)],
        },
      };
    }
    if (nextValue === lastAssignedNumber) {
      return SUCCESS;
    }
    await saveLastClinicalRecordNumberValue(
      transaction,
      nextValue,
      actorUserId,
    );
    return SUCCESS;
  });
}

export type SettingModification = { modifiedAt: Date; modifiedByName: string };

export type EditWindowSetting = {
  window: EditWindow;
  lastModification: SettingModification | null;
};

async function describeModification(record: {
  updatedByUserId: string | null;
  updatedAt: Date;
}): Promise<SettingModification | null> {
  if (!record.updatedByUserId) {
    return null;
  }
  const userNames = await findUserNames([record.updatedByUserId]);
  const modifiedByName = userNames.get(record.updatedByUserId);
  return modifiedByName
    ? { modifiedAt: record.updatedAt, modifiedByName }
    : null;
}

const MISSING_EDIT_WINDOW_MESSAGES: Record<EditWindowSettingKey, string> = {
  [DAILY_EVOLUTION_EDIT_WINDOW_KEY]:
    "Falta el parámetro de la ventana de edición de evoluciones.",
  [EPICRISIS_EDIT_WINDOW_KEY]:
    "Falta el parámetro de la ventana de edición de epicrisis.",
};

async function findEditWindowOrFail(key: EditWindowSettingKey) {
  const record = await findEditWindowRecord(key);
  if (!record) {
    throw new Error(MISSING_EDIT_WINDOW_MESSAGES[key]);
  }
  return { record, window: storedEditWindowSchema.parse(record.value) };
}

export async function getEditWindowSetting(
  key: EditWindowSettingKey,
): Promise<EditWindowSetting> {
  const { record, window } = await findEditWindowOrFail(key);
  return { window, lastModification: await describeModification(record) };
}

// RF-CFG-02: la ventana vigente al registrar una evolución.
export async function getDailyEvolutionEditWindow(): Promise<EditWindow> {
  return (await findEditWindowOrFail(DAILY_EVOLUTION_EDIT_WINDOW_KEY)).window;
}

// RF-CFG-01: la ventana vigente al emitir una epicrisis.
export async function getEpicrisisEditWindow(): Promise<EditWindow> {
  return (await findEditWindowOrFail(EPICRISIS_EDIT_WINDOW_KEY)).window;
}

function isSameEditWindow(first: EditWindow, second: EditWindow): boolean {
  if (first.mode !== second.mode) {
    return false;
  }
  if (first.mode === "immediate" || second.mode === "immediate") {
    return true;
  }
  return first.amount === second.amount && first.unit === second.unit;
}

export function updateEditWindow(
  actorUserId: string,
  key: EditWindowSettingKey,
  nextWindow: EditWindow,
): Promise<OperationResult> {
  return runInTransactionAs(actorUserId, async (transaction) => {
    const savedWindow = storedEditWindowSchema.parse(
      await lockEditWindowValue(transaction, key),
    );
    if (isSameEditWindow(savedWindow, nextWindow)) {
      return SUCCESS;
    }
    await saveEditWindowValue(transaction, key, nextWindow, actorUserId);
    return SUCCESS;
  });
}
