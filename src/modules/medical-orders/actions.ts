"use server";

import { z } from "zod";

import { requirePermission } from "@/modules/access";
import { GUEST_REJECTION_MESSAGES, guestIdSchema } from "@/modules/guests";
import {
  annulmentSchema,
  type AnnulmentInput,
} from "@/platform/field-validation";
import {
  type ActionResult,
  refreshOnSuccess,
  reject,
  toInvalidResult,
  toRejectedResult,
} from "@/platform/operation-result";

import {
  type MedicalOrderClarificationInput,
  medicalOrderClarificationSchema,
  medicalOrderIdSchema,
  type MedicalOrderInput,
  medicalOrderSchema,
} from "./schemas";
import {
  addMedicalOrderClarification,
  annulMedicalOrder,
  MEDICAL_ORDER_REJECTION_MESSAGES,
  registerMedicalOrder,
  updateMedicalOrder,
} from "./service";

const versionSchema = z.iso.datetime({
  error: MEDICAL_ORDER_REJECTION_MESSAGES.notAvailable,
});

export async function registerMedicalOrderAction(
  guestId: string,
  input: MedicalOrderInput,
): Promise<ActionResult> {
  const { access } = await requirePermission("guests.medical_orders.create");
  const parsedGuestId = guestIdSchema.safeParse(guestId);
  if (!parsedGuestId.success) {
    return reject(GUEST_REJECTION_MESSAGES.notFound);
  }
  const parsedOrder = medicalOrderSchema.safeParse(input);
  if (!parsedOrder.success) {
    return toInvalidResult(parsedOrder.error);
  }
  return refreshOnSuccess(
    await registerMedicalOrder(
      access.userId,
      parsedGuestId.data,
      parsedOrder.data.text,
    ),
  );
}

export async function updateMedicalOrderAction(
  medicalOrderId: string,
  version: string,
  input: MedicalOrderInput,
): Promise<ActionResult> {
  const { access } = await requirePermission("guests.medical_orders.update");
  const parsedMedicalOrderId = medicalOrderIdSchema.safeParse(medicalOrderId);
  if (!parsedMedicalOrderId.success) {
    return reject(MEDICAL_ORDER_REJECTION_MESSAGES.notAvailable);
  }
  const parsedVersion = versionSchema.safeParse(version);
  if (!parsedVersion.success) {
    return toRejectedResult(parsedVersion.error);
  }
  const parsedOrder = medicalOrderSchema.safeParse(input);
  if (!parsedOrder.success) {
    return toInvalidResult(parsedOrder.error);
  }
  return refreshOnSuccess(
    await updateMedicalOrder(
      access.userId,
      parsedMedicalOrderId.data,
      parsedVersion.data,
      parsedOrder.data.text,
    ),
  );
}

export async function annulMedicalOrderAction(
  medicalOrderId: string,
  input: AnnulmentInput,
): Promise<ActionResult> {
  const { access } = await requirePermission("guests.medical_orders.annul");
  const parsedMedicalOrderId = medicalOrderIdSchema.safeParse(medicalOrderId);
  if (!parsedMedicalOrderId.success) {
    return reject(MEDICAL_ORDER_REJECTION_MESSAGES.notAvailable);
  }
  const parsedAnnulment = annulmentSchema.safeParse(input);
  if (!parsedAnnulment.success) {
    return toInvalidResult(parsedAnnulment.error);
  }
  return refreshOnSuccess(
    await annulMedicalOrder(
      access.userId,
      parsedMedicalOrderId.data,
      parsedAnnulment.data.reason,
    ),
  );
}

export async function addMedicalOrderClarificationAction(
  medicalOrderId: string,
  input: MedicalOrderClarificationInput,
): Promise<ActionResult> {
  const { access } = await requirePermission("guests.medical_orders.create");
  const parsedMedicalOrderId = medicalOrderIdSchema.safeParse(medicalOrderId);
  if (!parsedMedicalOrderId.success) {
    return reject(MEDICAL_ORDER_REJECTION_MESSAGES.notAvailable);
  }
  const parsedClarification = medicalOrderClarificationSchema.safeParse(input);
  if (!parsedClarification.success) {
    return toInvalidResult(parsedClarification.error);
  }
  return refreshOnSuccess(
    await addMedicalOrderClarification(
      access.userId,
      parsedMedicalOrderId.data,
      parsedClarification.data.text,
    ),
  );
}
