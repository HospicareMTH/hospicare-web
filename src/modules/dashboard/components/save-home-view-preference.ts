"use client";

import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";

import { saveHomeViewPreferenceAction } from "../actions";
import type { HomeViewPreference } from "../schemas";

export const SAVE_HOME_VIEW_FAILED_MESSAGE =
  "No pudimos guardar cómo querés ver el inicio. Volvé a intentarlo.";

export async function saveHomeViewPreference(
  preference: HomeViewPreference,
): Promise<boolean> {
  try {
    const result = await saveHomeViewPreferenceAction(preference);
    if (result.status === "success") {
      return true;
    }
  } catch (error) {
    unstable_rethrow(error);
    console.error("No se pudo guardar la vista del inicio.", error);
  }
  toast.error(SAVE_HOME_VIEW_FAILED_MESSAGE);
  return false;
}
