"use server";

import { refresh } from "next/cache";

import { requirePermission } from "@/modules/access";
import { GUEST_REJECTION_MESSAGES, guestIdSchema } from "@/modules/guests";
import { reject, toInvalidResult } from "@/platform/operation-result";

import { type EpicrisisInput, epicrisisInputSchema } from "./schemas";
import { issueEpicrisis, type IssueEpicrisisResult } from "./service";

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
