"use server";

import { requirePermission } from "@/modules/access";
import {
  type ActionResult,
  refreshOnSuccess,
  toInvalidResult,
} from "@/platform/operation-result";

import {
  type EditWindowInput,
  editWindowInputSchema,
  type LastClinicalRecordNumberInput,
  lastClinicalRecordNumberInputSchema,
} from "./schemas";
import { updateEditWindow, updateLastClinicalRecordNumber } from "./service";
import {
  DAILY_EVOLUTION_EDIT_WINDOW_KEY,
  type EditWindowSettingKey,
  EPICRISIS_EDIT_WINDOW_KEY,
} from "./tables";

export async function updateLastClinicalRecordNumberAction(
  input: LastClinicalRecordNumberInput,
): Promise<ActionResult> {
  const { access } = await requirePermission("admin.system_settings.update");
  const parsedInput = lastClinicalRecordNumberInputSchema.safeParse(input);
  if (!parsedInput.success) {
    return toInvalidResult(parsedInput.error);
  }
  const result = await updateLastClinicalRecordNumber(
    access.userId,
    parsedInput.data.lastClinicalRecordNumber,
  );
  return result.status === "invalid" ? result : refreshOnSuccess(result);
}

async function saveEditWindow(
  key: EditWindowSettingKey,
  input: EditWindowInput,
): Promise<ActionResult> {
  const { access } = await requirePermission("admin.system_settings.update");
  const parsedInput = editWindowInputSchema.safeParse(input);
  if (!parsedInput.success) {
    return toInvalidResult(parsedInput.error);
  }
  return refreshOnSuccess(
    await updateEditWindow(access.userId, key, parsedInput.data),
  );
}

export async function updateDailyEvolutionEditWindowAction(
  input: EditWindowInput,
): Promise<ActionResult> {
  return saveEditWindow(DAILY_EVOLUTION_EDIT_WINDOW_KEY, input);
}

export async function updateEpicrisisEditWindowAction(
  input: EditWindowInput,
): Promise<ActionResult> {
  return saveEditWindow(EPICRISIS_EDIT_WINDOW_KEY, input);
}
