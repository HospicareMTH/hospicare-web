import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import {
  ANNULMENT_REASON_LIMITS,
  type TextLengthLimits,
} from "@/platform/field-validation";

// RF-REU-02 y RF-REU-05.
export const TEAM_MEETING_TEXT_LIMITS: TextLengthLimits = {
  minLength: 10,
  maxLength: 10_000,
};

export const TEAM_MEETING_CLARIFICATION_TEXT_LIMITS: TextLengthLimits = {
  minLength: 10,
  maxLength: 5000,
};

function lengthRange({ minLength, maxLength }: TextLengthLimits) {
  return sql.raw(`between ${minLength} and ${maxLength}`);
}

export const teamMeetings = pgTable(
  "team_meetings",
  {
    id: uuid().primaryKey().defaultRandom(),
    guestId: uuid().notNull(),
    authorUserId: text(),
    signature: text().notNull(),
    meetingDate: date({ mode: "string" }).notNull(),
    text: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull(),
    // RF-CFG-07: el límite se fija al registrarla y no cambia con la configuración.
    editableUntil: timestamp({ withTimezone: true }).notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull(),
    // Sección 9: quién la anuló consta en el registro de actividad, no en la reunión.
    annulledAt: timestamp({ withTimezone: true }),
    annulmentReason: text(),
  },
  (table) => [
    index("team_meetings_guest_meeting_date_index").on(
      table.guestId,
      table.meetingDate,
      table.createdAt,
    ),
    check(
      "team_meetings_text_length",
      sql`char_length(${table.text}) ${lengthRange(TEAM_MEETING_TEXT_LIMITS)}`,
    ),
    check(
      "team_meetings_signature_present",
      sql`char_length(${table.signature}) > 0`,
    ),
    check(
      "team_meetings_editable_until_after_creation",
      sql`${table.editableUntil} >= ${table.createdAt}`,
    ),
    check(
      "team_meetings_annulment_completeness",
      sql`(${table.annulledAt} is null) = (${table.annulmentReason} is null)`,
    ),
    check(
      "team_meetings_annulment_reason_length",
      sql`char_length(${table.annulmentReason}) ${lengthRange(ANNULMENT_REASON_LIMITS)}`,
    ),
  ],
);

export const teamMeetingClarifications = pgTable(
  "team_meeting_clarifications",
  {
    id: uuid().primaryKey().defaultRandom(),
    teamMeetingId: uuid().notNull(),
    authorUserId: text(),
    signature: text().notNull(),
    text: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => [
    index("team_meeting_clarifications_team_meeting_index").on(
      table.teamMeetingId,
      table.createdAt,
    ),
    check(
      "team_meeting_clarifications_text_length",
      sql`char_length(${table.text}) ${lengthRange(TEAM_MEETING_CLARIFICATION_TEXT_LIMITS)}`,
    ),
    check(
      "team_meeting_clarifications_signature_present",
      sql`char_length(${table.signature}) > 0`,
    ),
  ],
);
