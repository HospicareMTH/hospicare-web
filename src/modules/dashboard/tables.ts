import { sql } from "drizzle-orm";
import { check, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const HOME_BLOCKS = ["guests_in_care", "pending_interviews"] as const;

export type HomeBlock = (typeof HOME_BLOCKS)[number];

// RF-DAS-03: cómo ve cada persona su inicio; sin fila, todo visible.
export const homeViewPreferences = pgTable(
  "home_view_preferences",
  {
    userId: text().primaryKey(),
    hiddenBlocks: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    // SB-06: sin uso; se conserva para la versión anterior, igual que weekly_activity entre los bloques.
    weeklyActivityView: text().notNull().default("numbers"),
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
