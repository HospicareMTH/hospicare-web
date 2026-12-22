import { z } from "zod";

import {
  pastOrTodayDateSchema,
  requiredTextSchema,
} from "@/platform/field-validation";

import {
  TEAM_MEETING_CLARIFICATION_TEXT_LIMITS,
  TEAM_MEETING_TEXT_LIMITS,
} from "./tables";

export const teamMeetingSchema = z.object({
  meetingDate: pastOrTodayDateSchema("La fecha de la reunión"),
  text: requiredTextSchema("El resumen", TEAM_MEETING_TEXT_LIMITS),
});

export type TeamMeetingInput = z.input<typeof teamMeetingSchema>;

export type TeamMeetingDetails = z.output<typeof teamMeetingSchema>;

export const clarificationSchema = z.object({
  text: requiredTextSchema(
    "La nota aclaratoria",
    TEAM_MEETING_CLARIFICATION_TEXT_LIMITS,
  ),
});

export type ClarificationInput = z.input<typeof clarificationSchema>;

export const teamMeetingIdSchema = z.uuid();

export const CLARIFICATION_LABEL = "Nota aclaratoria";
