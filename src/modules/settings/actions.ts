"use server";

import { z } from "zod";

import { requirePermission } from "@/modules/access";
import {
  type ActionResult,
  refreshOnSuccess,
  toInvalidResult,
  toRejectedResult,
} from "@/platform/operation-result";

import {
  type EditWindowInput,
  editWindowInputSchema,
  type LastClinicalRecordNumberInput,
  lastClinicalRecordNumberInputSchema,
  type MedicalOrderTemplateInput,
  medicalOrderTemplateInputSchema,
} from "./schemas";
import {
  MEDICAL_ORDER_TEMPLATE_REJECTION_MESSAGES,
  updateEditWindow,
  updateLastClinicalRecordNumber,
  updateMedicalOrderTemplate,
} from "./service";
import {
  DAILY_EVOLUTION_EDIT_WINDOW_KEY,
  type EditWindowSettingKey,
  EPICRISIS_EDIT_WINDOW_KEY,
  MEDICAL_ORDER_EDIT_WINDOW_KEY,
  TEAM_MEETING_EDIT_WINDOW_KEY,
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

export async function updateMedicalOrderEditWindowAction(
  input: EditWindowInput,
): Promise<ActionResult> {
  return saveEditWindow(MEDICAL_ORDER_EDIT_WINDOW_KEY, input);
}

export async function updateTeamMeetingEditWindowAction(
  input: EditWindowInput,
): Promise<ActionResult> {
  return saveEditWindow(TEAM_MEETING_EDIT_WINDOW_KEY, input);
}

const templateVersionSchema = z.iso.datetime({
  error: MEDICAL_ORDER_TEMPLATE_REJECTION_MESSAGES.changedMeanwhile,
});

export async function updateMedicalOrderTemplateAction(
  version: string,
  input: MedicalOrderTemplateInput,
): Promise<ActionResult> {
  const { access } = await requirePermission("admin.system_settings.update");
  const parsedVersion = templateVersionSchema.safeParse(version);
  if (!parsedVersion.success) {
    return toRejectedResult(parsedVersion.error);
  }
  const parsedInput = medicalOrderTemplateInputSchema.safeParse(input);
  if (!parsedInput.success) {
    return toInvalidResult(parsedInput.error);
  }
  return refreshOnSuccess(
    await updateMedicalOrderTemplate(
      access.userId,
      parsedVersion.data,
      parsedInput.data.template,
    ),
  );
}
