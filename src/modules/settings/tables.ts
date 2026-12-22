import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  check,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const LAST_CLINICAL_RECORD_NUMBER_KEY = "last_clinical_record_number";
export const DAILY_EVOLUTION_EDIT_WINDOW_KEY = "daily_evolution_edit_window";
export const EPICRISIS_EDIT_WINDOW_KEY = "epicrisis_edit_window";
export const MEDICAL_ORDER_EDIT_WINDOW_KEY = "medical_order_edit_window";
export const MEDICAL_ORDER_TEMPLATE_KEY = "medical_order_template";
export const TEAM_MEETING_EDIT_WINDOW_KEY = "team_meeting_edit_window";

export const SYSTEM_SETTING_KEYS = [
  LAST_CLINICAL_RECORD_NUMBER_KEY,
  DAILY_EVOLUTION_EDIT_WINDOW_KEY,
  EPICRISIS_EDIT_WINDOW_KEY,
  MEDICAL_ORDER_EDIT_WINDOW_KEY,
  MEDICAL_ORDER_TEMPLATE_KEY,
  TEAM_MEETING_EDIT_WINDOW_KEY,
] as const;

export type SystemSettingKey = (typeof SYSTEM_SETTING_KEYS)[number];

export type EditWindowSettingKey =
  | typeof DAILY_EVOLUTION_EDIT_WINDOW_KEY
  | typeof EPICRISIS_EDIT_WINDOW_KEY
  | typeof MEDICAL_ORDER_EDIT_WINDOW_KEY
  | typeof TEAM_MEETING_EDIT_WINDOW_KEY;

// RF-CFG-06: la plantilla puede quedar vacía y llega hasta 10.000 caracteres.
export const MEDICAL_ORDER_TEMPLATE_MAX_LENGTH = 10_000;

export const EDIT_WINDOW_UNITS = ["minutes", "hours", "days"] as const;

export type EditWindowUnit = (typeof EDIT_WINDOW_UNITS)[number];

// RF-CFG-01 y RF-CFG-02: de 1 minuto a 30 días.
export const EDIT_WINDOW_MAXIMUM_AMOUNTS: Record<EditWindowUnit, number> = {
  minutes: 30 * 24 * 60,
  hours: 30 * 24,
  days: 30,
};

function editWindowFormatCheck(
  constraintName: string,
  windowKey: SystemSettingKey,
  key: AnyPgColumn,
  value: AnyPgColumn,
) {
  return check(
    constraintName,
    sql`${key} <> ${sql.raw(`'${windowKey}'`)} or ${value} = '{"mode": "immediate"}'::jsonb or (
        ${value} ->> 'mode' = 'duration'
        and (${value} - 'mode' - 'amount' - 'unit') = '{}'::jsonb
        and jsonb_typeof(${value} -> 'amount') = 'number'
        and (${value} ->> 'amount') ~ '^[1-9][0-9]*$'
        and (
          (${value} ->> 'unit' = 'minutes' and (${value} ->> 'amount')::numeric <= ${sql.raw(String(EDIT_WINDOW_MAXIMUM_AMOUNTS.minutes))})
          or (${value} ->> 'unit' = 'hours' and (${value} ->> 'amount')::numeric <= ${sql.raw(String(EDIT_WINDOW_MAXIMUM_AMOUNTS.hours))})
          or (${value} ->> 'unit' = 'days' and (${value} ->> 'amount')::numeric <= ${sql.raw(String(EDIT_WINDOW_MAXIMUM_AMOUNTS.days))})
        )
      )`,
  );
}

export const systemSettings = pgTable(
  "system_settings",
  {
    key: text({ enum: SYSTEM_SETTING_KEYS }).primaryKey(),
    value: jsonb().notNull(),
    updatedByUserId: text(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "system_settings_key_values",
      sql`${table.key} in ('last_clinical_record_number', 'daily_evolution_edit_window', 'epicrisis_edit_window', 'medical_order_edit_window', 'medical_order_template', 'team_meeting_edit_window')`,
    ),
    check(
      "system_settings_last_clinical_record_number_format",
      sql`${table.key} <> 'last_clinical_record_number' or (jsonb_typeof(${table.value}) = 'number' and (${table.value} #>> '{}') ~ '^[0-9]+$')`,
    ),
    editWindowFormatCheck(
      "system_settings_daily_evolution_edit_window_format",
      DAILY_EVOLUTION_EDIT_WINDOW_KEY,
      table.key,
      table.value,
    ),
    editWindowFormatCheck(
      "system_settings_epicrisis_edit_window_format",
      EPICRISIS_EDIT_WINDOW_KEY,
      table.key,
      table.value,
    ),
    editWindowFormatCheck(
      "system_settings_medical_order_edit_window_format",
      MEDICAL_ORDER_EDIT_WINDOW_KEY,
      table.key,
      table.value,
    ),
    editWindowFormatCheck(
      "system_settings_team_meeting_edit_window_format",
      TEAM_MEETING_EDIT_WINDOW_KEY,
      table.key,
      table.value,
    ),
    check(
      "system_settings_medical_order_template_format",
      sql`${table.key} <> 'medical_order_template' or (jsonb_typeof(${table.value}) = 'string' and char_length(${table.value} #>> '{}') <= ${sql.raw(String(MEDICAL_ORDER_TEMPLATE_MAX_LENGTH))})`,
    ),
  ],
);
