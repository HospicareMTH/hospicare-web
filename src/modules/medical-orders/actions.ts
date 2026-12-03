"use server";

import { requirePermission } from "@/modules/access";
import { GUEST_REJECTION_MESSAGES, guestIdSchema } from "@/modules/guests";
import {
  type ActionResult,
  refreshOnSuccess,
  reject,
  toInvalidResult,
} from "@/platform/operation-result";

import { type MedicalOrderInput, medicalOrderSchema } from "./schemas";
import { registerMedicalOrder } from "./service";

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
