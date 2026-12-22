import { findUserNames } from "@/modules/access";
import {
  type DatabaseTransaction,
  runInTransactionAs,
} from "@/platform/database/client";
import {
  type ActionResult,
  type OperationResult,
  reject,
  SUCCESS,
} from "@/platform/operation-result";

import {
  findEditWindowRecord,
  findLastClinicalRecordNumberRecord,
  findMedicalOrderTemplateRecord,
  lockEditWindowValue,
  lockMedicalOrderTemplateRecord,
  saveEditWindowValue,
  lockLastClinicalRecordNumberValue,
  saveAssignedClinicalRecordNumberValue,
  saveLastClinicalRecordNumberValue,
  saveMedicalOrderTemplateValue,
} from "./repository";
import {
  describeMinimumNumber,
  type EditWindow,
  storedClinicalRecordNumberSchema,
  storedEditWindowSchema,
  storedMedicalOrderTemplateSchema,
} from "./schemas";
import {
  DAILY_EVOLUTION_EDIT_WINDOW_KEY,
  type EditWindowSettingKey,
  EPICRISIS_EDIT_WINDOW_KEY,
  MEDICAL_ORDER_EDIT_WINDOW_KEY,
  TEAM_MEETING_EDIT_WINDOW_KEY,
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
  [MEDICAL_ORDER_EDIT_WINDOW_KEY]:
    "Falta el parámetro de la ventana de edición de indicaciones.",
  [TEAM_MEETING_EDIT_WINDOW_KEY]:
    "Falta el parámetro de la ventana de edición de reuniones de equipo.",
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

// RF-CFG-05: la ventana vigente al registrar una indicación.
export async function getMedicalOrderEditWindow(): Promise<EditWindow> {
  return (await findEditWindowOrFail(MEDICAL_ORDER_EDIT_WINDOW_KEY)).window;
}

// RF-CFG-07: la ventana vigente al registrar una reunión de equipo.
export async function getTeamMeetingEditWindow(): Promise<EditWindow> {
  return (await findEditWindowOrFail(TEAM_MEETING_EDIT_WINDOW_KEY)).window;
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

export const MEDICAL_ORDER_TEMPLATE_REJECTION_MESSAGES = {
  changedMeanwhile:
    "Otra persona cambió la plantilla mientras la editabas, así que tus cambios no se guardaron. Actualizá la pantalla para ver la versión actual.",
} as const;

const MISSING_MEDICAL_ORDER_TEMPLATE_MESSAGE =
  "Falta el parámetro de la plantilla de indicaciones.";

export type MedicalOrderTemplateSetting = {
  template: string;
  version: string;
  lastModification: SettingModification | null;
};

function toVersion(updatedAt: Date): string {
  return updatedAt.toISOString();
}

// RF-CFG-06: la plantilla vigente y su versión, para no pisar el cambio de otra persona.
export async function getMedicalOrderTemplateSetting(): Promise<MedicalOrderTemplateSetting> {
  const record = await findMedicalOrderTemplateRecord();
  if (!record) {
    throw new Error(MISSING_MEDICAL_ORDER_TEMPLATE_MESSAGE);
  }
  return {
    template: storedMedicalOrderTemplateSchema.parse(record.value),
    version: toVersion(record.updatedAt),
    lastModification: await describeModification(record),
  };
}

export function updateMedicalOrderTemplate(
  actorUserId: string,
  expectedVersion: string,
  template: string,
): Promise<OperationResult> {
  return runInTransactionAs(actorUserId, async (transaction) => {
    const saved = await lockMedicalOrderTemplateRecord(transaction);
    if (!saved) {
      throw new Error(MISSING_MEDICAL_ORDER_TEMPLATE_MESSAGE);
    }
    if (toVersion(saved.updatedAt) !== expectedVersion) {
      return reject(MEDICAL_ORDER_TEMPLATE_REJECTION_MESSAGES.changedMeanwhile);
    }
    if (storedMedicalOrderTemplateSchema.parse(saved.value) === template) {
      return SUCCESS;
    }
    await saveMedicalOrderTemplateValue(transaction, template, actorUserId);
    return SUCCESS;
  });
}

// RF-IND-02: el texto con el que empieza una indicación nueva.
export async function getMedicalOrderTemplate(): Promise<string> {
  return (await getMedicalOrderTemplateSetting()).template;
}
