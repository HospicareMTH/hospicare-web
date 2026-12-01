import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const BYTES_PER_MEGABYTE = 1024 * 1024;

export const IMAGE_MAX_SIZE_BYTES = 8 * BYTES_PER_MEGABYTE;
export const DOCUMENT_MAX_SIZE_BYTES = 16 * BYTES_PER_MEGABYTE;
export const ATTACHMENT_FILE_NAME_MAX_LENGTH = 255;

const IMAGE_CONTENT_TYPES = ["image/jpeg", "image/png"] as const;

export const ATTACHMENT_CONTENT_TYPES = [
  "application/pdf",
  ...IMAGE_CONTENT_TYPES,
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;

export type AttachmentContentType = (typeof ATTACHMENT_CONTENT_TYPES)[number];

function quoteValues(values: readonly string[]): string {
  return values.map((value) => `'${value}'`).join(", ");
}

function declaredFileChecks(
  tableName: string,
  columns: {
    fileName: AnyPgColumn;
    contentType: AnyPgColumn;
    sizeBytes: AnyPgColumn;
    admissionInterviewId: AnyPgColumn;
    physicalEvaluationId: AnyPgColumn;
  },
) {
  return [
    check(
      `${tableName}_file_name_length`,
      sql`char_length(${columns.fileName}) between 1 and ${sql.raw(String(ATTACHMENT_FILE_NAME_MAX_LENGTH))}`,
    ),
    check(
      `${tableName}_file_name_without_folder`,
      sql`${columns.fileName} !~ '[/\\\\]'`,
    ),
    check(
      `${tableName}_content_type_allowed`,
      sql`${columns.contentType} in (${sql.raw(quoteValues(ATTACHMENT_CONTENT_TYPES))})`,
    ),
    check(
      `${tableName}_size_allowed`,
      sql`${columns.sizeBytes} > 0 and ${columns.sizeBytes} <= case
        when ${columns.contentType} in (${sql.raw(quoteValues(IMAGE_CONTENT_TYPES))})
        then ${sql.raw(String(IMAGE_MAX_SIZE_BYTES))}
        else ${sql.raw(String(DOCUMENT_MAX_SIZE_BYTES))}
      end`,
    ),
    check(
      `${tableName}_single_target`,
      sql`num_nonnulls(${columns.admissionInterviewId}, ${columns.physicalEvaluationId}) = 1`,
    ),
  ];
}

export const attachments = pgTable(
  "attachments",
  {
    id: uuid().primaryKey().defaultRandom(),
    objectKey: text().notNull().unique(),
    fileName: text().notNull(),
    contentType: text({ enum: ATTACHMENT_CONTENT_TYPES }).notNull(),
    sizeBytes: integer().notNull(),
    admissionInterviewId: uuid(),
    physicalEvaluationId: uuid(),
    uploadedByUserId: text(),
    uploadedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    removedAt: timestamp({ withTimezone: true }),
    removedByUserId: text(),
  },
  (table) => [
    index("attachments_admission_interview_index").on(
      table.admissionInterviewId,
    ),
    index("attachments_physical_evaluation_index").on(
      table.physicalEvaluationId,
    ),
    ...declaredFileChecks("attachments", table),
    check(
      "attachments_removed_by_requires_removed_at",
      sql`${table.removedByUserId} is null or ${table.removedAt} is not null`,
    ),
    check(
      "attachments_removed_after_upload",
      sql`${table.removedAt} >= ${table.uploadedAt}`,
    ),
  ],
);

export const attachmentUploads = pgTable(
  "attachment_uploads",
  {
    id: uuid().primaryKey().defaultRandom(),
    objectKey: text().notNull().unique(),
    fileName: text().notNull(),
    contentType: text({ enum: ATTACHMENT_CONTENT_TYPES }).notNull(),
    sizeBytes: integer().notNull(),
    admissionInterviewId: uuid(),
    physicalEvaluationId: uuid(),
    requestedByUserId: text(),
    requestedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    completedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    ...declaredFileChecks("attachment_uploads", table),
    check(
      "attachment_uploads_expires_after_request",
      sql`${table.expiresAt} > ${table.requestedAt}`,
    ),
    check(
      "attachment_uploads_completed_after_request",
      sql`${table.completedAt} >= ${table.requestedAt}`,
    ),
  ],
);
