"use client";

import { registerTeamMeetingAction } from "../actions";
import { TeamMeetingForm } from "./team-meeting-form";

export function TeamMeetingComposer({
  guestId,
  signature,
  today,
}: {
  guestId: string;
  signature: string;
  today: string;
}) {
  return (
    <TeamMeetingForm
      today={today}
      signature={signature}
      submitLabel="Registrar reunión"
      pendingLabel="Registrando…"
      successMessage="Reunión registrada."
      save={(input) => registerTeamMeetingAction(guestId, input)}
    />
  );
}
