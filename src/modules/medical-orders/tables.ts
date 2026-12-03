import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  check,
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

// RF-IND-02 y RF-IND-05.
export const MEDICAL_ORDER_TEXT_LIMITS: TextLengthLimits = {
  minLength: 10,
  maxLength: 10_000,
};

export const MEDICAL_ORDER_CLARIFICATION_TEXT_LIMITS: TextLengthLimits = {
  minLength: 10,
  maxLength: 5000,
};

function lengthBetween(column: AnyPgColumn, limits: TextLengthLimits) {
  return sql`char_length(${column}) between ${sql.raw(String(limits.minLength))} and ${sql.raw(String(limits.maxLength))}`;
}

export const medicalOrders = pgTable(
  "medical_orders",
  {
    id: uuid().primaryKey().defaultRandom(),
    guestId: uuid().notNull(),
    authorUserId: text(),
    signature: text().notNull(),
    // RF-DOC-07 y RN-08: el documento se firma con el nombre y la matrícula vigentes al registrarla.
    signerName: text().notNull(),
    signerLicenseNumber: text(),
    text: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull(),
    // RF-CFG-03: el límite se fija al registrarla y no cambia con la configuración.
    editableUntil: timestamp({ withTimezone: true }).notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull(),
    // Sección 9: quién la anuló consta en el registro de actividad, no en la indicación.
    annulledAt: timestamp({ withTimezone: true }),
    annulmentReason: text(),
  },
  (table) => [
    index("medical_orders_guest_created_at_index").on(
      table.guestId,
      table.createdAt,
    ),
    check(
      "medical_orders_text_length",
      lengthBetween(table.text, MEDICAL_ORDER_TEXT_LIMITS),
    ),
    check(
      "medical_orders_signature_present",
      sql`char_length(${table.signature}) > 0`,
    ),
    check(
      "medical_orders_signer_name_present",
      sql`char_length(${table.signerName}) > 0`,
    ),
    check(
      "medical_orders_editable_until_after_creation",
      sql`${table.editableUntil} >= ${table.createdAt}`,
    ),
    check(
      "medical_orders_annulment_completeness",
      sql`(${table.annulledAt} is null) = (${table.annulmentReason} is null)`,
    ),
    check(
      "medical_orders_annulment_reason_length",
      lengthBetween(table.annulmentReason, ANNULMENT_REASON_LIMITS),
    ),
  ],
);

export const medicalOrderClarifications = pgTable(
  "medical_order_clarifications",
  {
    id: uuid().primaryKey().defaultRandom(),
    medicalOrderId: uuid().notNull(),
    authorUserId: text(),
    signature: text().notNull(),
    text: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => [
    index("medical_order_clarifications_medical_order_index").on(
      table.medicalOrderId,
      table.createdAt,
    ),
    check(
      "medical_order_clarifications_text_length",
      lengthBetween(table.text, MEDICAL_ORDER_CLARIFICATION_TEXT_LIMITS),
    ),
    check(
      "medical_order_clarifications_signature_present",
      sql`char_length(${table.signature}) > 0`,
    ),
  ],
);
