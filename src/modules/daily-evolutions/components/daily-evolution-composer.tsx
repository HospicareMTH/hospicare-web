"use client";

import { ClinicalTextForm } from "@/components/shared/clinical-text-form";

import { registerDailyEvolutionAction } from "../actions";
import { DAILY_EVOLUTION_TEXT_LIMITS } from "../tables";

export function DailyEvolutionComposer({
  guestId,
  signature,
}: {
  guestId: string;
  signature: string;
}) {
  return (
    <ClinicalTextForm
      label="Nueva evolución"
      limits={DAILY_EVOLUTION_TEXT_LIMITS}
      signature={signature}
      submitLabel="Registrar evolución"
      pendingLabel="Registrando…"
      successMessage="Evolución registrada."
      save={(input) => registerDailyEvolutionAction(guestId, input)}
    />
  );
}
