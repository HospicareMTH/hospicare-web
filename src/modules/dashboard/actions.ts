"use server";

import { requireSession } from "@/modules/access";
import {
  type ActionResult,
  toInvalidResult,
} from "@/platform/operation-result";

import { saveHomeViewPreference } from "./service";
import { homeViewPreferenceSchema } from "./schemas";

// RF-DAS-03: cada persona guarda solo su propia vista del inicio.
export async function saveHomeViewPreferenceAction(
  input: unknown,
): Promise<ActionResult> {
  const { user } = await requireSession();
  const preference = homeViewPreferenceSchema.safeParse(input);
  if (!preference.success) {
    return toInvalidResult(preference.error);
  }
  return saveHomeViewPreference(user.id, preference.data);
}
