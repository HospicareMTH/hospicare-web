"use server";

import { refresh } from "next/cache";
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
  epicrisisIdSchema,
  type EpicrisisInput,
  epicrisisInputSchema,
} from "./schemas";
import {
  annulEpicrisis,
  EPICRISIS_REJECTION_MESSAGES,
  issueEpicrisis,
  type IssueEpicrisisResult,
  updateEpicrisis,
} from "./service";

const versionSchema = z.iso.datetime({
  error: "La epicrisis que estás editando no es válida. Actualizá la pantalla.",
});

export async function issueEpicrisisAction(
  guestId: string,
  input: EpicrisisInput,
): Promise<IssueEpicrisisResult> {
  const { name, access } = await requirePermission("epicrises.records.create");
  const parsedGuestId = guestIdSchema.safeParse(guestId);
  if (!parsedGuestId.success) {
    return reject(GUEST_REJECTION_MESSAGES.notFound);
  }
  const parsedInput = epicrisisInputSchema.safeParse(input);
  if (!parsedInput.success) {
    return toInvalidResult(parsedInput.error);
  }
  const result = await issueEpicrisis(
    { userId: access.userId, name },
    parsedGuestId.data,
    parsedInput.data,
  );
  if (result.status === "success") {
    refresh();
  }
  return result;
}

export async function updateEpicrisisAction(
  epicrisisId: string,
  version: string,
  input: EpicrisisInput,
): Promise<ActionResult> {
  const { access } = await requirePermission("epicrises.records.update");
  const parsedId = epicrisisIdSchema.safeParse(epicrisisId);
  if (!parsedId.success) {
    return reject(EPICRISIS_REJECTION_MESSAGES.notFound);
  }
  const parsedVersion = versionSchema.safeParse(version);
  if (!parsedVersion.success) {
    return toRejectedResult(parsedVersion.error);
  }
  const parsedInput = epicrisisInputSchema.safeParse(input);
  if (!parsedInput.success) {
    return toInvalidResult(parsedInput.error);
  }
  const result = await updateEpicrisis(
    access.userId,
    parsedId.data,
    parsedVersion.data,
    parsedInput.data,
  );
  return result.status === "invalid" ? result : refreshOnSuccess(result);
}

export async function annulEpicrisisAction(
  epicrisisId: string,
  input: AnnulmentInput,
): Promise<ActionResult> {
  const { access } = await requirePermission("epicrises.records.annul");
  const parsedId = epicrisisIdSchema.safeParse(epicrisisId);
  if (!parsedId.success) {
    return reject(EPICRISIS_REJECTION_MESSAGES.notFound);
  }
  const parsedAnnulment = annulmentSchema.safeParse(input);
  if (!parsedAnnulment.success) {
    return toInvalidResult(parsedAnnulment.error);
  }
  return refreshOnSuccess(
    await annulEpicrisis(
      access.userId,
      parsedId.data,
      parsedAnnulment.data.reason,
    ),
  );
}
