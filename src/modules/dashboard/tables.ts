import { sql } from "drizzle-orm";
import { check, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const HOME_BLOCKS = [
  "weekly_activity",
  "guests_in_care",
  "pending_interviews",
] as const;

export type HomeBlock = (typeof HOME_BLOCKS)[number];

export const WEEKLY_ACTIVITY_VIEWS = ["numbers", "chart"] as const;

export type WeeklyActivityView = (typeof WEEKLY_ACTIVITY_VIEWS)[number];

// RF-DAS-03: cómo ve cada persona su inicio; sin fila, todo visible y en números.
export const homeViewPreferences = pgTable(
  "home_view_preferences",
  {
    userId: text().primaryKey(),
    hiddenBlocks: text({ enum: HOME_BLOCKS })
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    weeklyActivityView: text({ enum: WEEKLY_ACTIVITY_VIEWS })
      .notNull()
      .default("numbers"),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "home_view_preferences_hidden_blocks_known",
      sql`${table.hiddenBlocks} <@ array['weekly_activity', 'guests_in_care', 'pending_interviews']::text[]`,
    ),
    check(
      "home_view_preferences_weekly_activity_view_known",
      sql`${table.weeklyActivityView} in ('numbers', 'chart')`,
    ),
  ],
);
