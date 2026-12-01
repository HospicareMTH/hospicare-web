CREATE TABLE "attachment_uploads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"object_key" text NOT NULL,
	"file_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"admission_interview_id" uuid,
	"physical_evaluation_id" uuid,
	"requested_by_user_id" text,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "attachment_uploads_objectKey_unique" UNIQUE("object_key"),
	CONSTRAINT "attachment_uploads_file_name_length" CHECK (char_length("attachment_uploads"."file_name") between 1 and 255),
	CONSTRAINT "attachment_uploads_file_name_without_folder" CHECK ("attachment_uploads"."file_name" !~ '[/\\]'),
	CONSTRAINT "attachment_uploads_content_type_allowed" CHECK ("attachment_uploads"."content_type" in ('application/pdf', 'image/jpeg', 'image/png', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')),
	CONSTRAINT "attachment_uploads_size_allowed" CHECK ("attachment_uploads"."size_bytes" > 0 and "attachment_uploads"."size_bytes" <= case
        when "attachment_uploads"."content_type" in ('image/jpeg', 'image/png')
        then 8388608
        else 16777216
      end),
	CONSTRAINT "attachment_uploads_single_target" CHECK (num_nonnulls("attachment_uploads"."admission_interview_id", "attachment_uploads"."physical_evaluation_id") = 1),
	CONSTRAINT "attachment_uploads_expires_after_request" CHECK ("attachment_uploads"."expires_at" > "attachment_uploads"."requested_at"),
	CONSTRAINT "attachment_uploads_completed_after_request" CHECK ("attachment_uploads"."completed_at" >= "attachment_uploads"."requested_at")
);
--> statement-breakpoint
CREATE TABLE "attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"object_key" text NOT NULL,
	"file_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"admission_interview_id" uuid,
	"physical_evaluation_id" uuid,
	"uploaded_by_user_id" text,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone,
	"removed_by_user_id" text,
	CONSTRAINT "attachments_objectKey_unique" UNIQUE("object_key"),
	CONSTRAINT "attachments_file_name_length" CHECK (char_length("attachments"."file_name") between 1 and 255),
	CONSTRAINT "attachments_file_name_without_folder" CHECK ("attachments"."file_name" !~ '[/\\]'),
	CONSTRAINT "attachments_content_type_allowed" CHECK ("attachments"."content_type" in ('application/pdf', 'image/jpeg', 'image/png', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')),
	CONSTRAINT "attachments_size_allowed" CHECK ("attachments"."size_bytes" > 0 and "attachments"."size_bytes" <= case
        when "attachments"."content_type" in ('image/jpeg', 'image/png')
        then 8388608
        else 16777216
      end),
	CONSTRAINT "attachments_single_target" CHECK (num_nonnulls("attachments"."admission_interview_id", "attachments"."physical_evaluation_id") = 1),
	CONSTRAINT "attachments_removed_by_requires_removed_at" CHECK ("attachments"."removed_by_user_id" is null or "attachments"."removed_at" is not null),
	CONSTRAINT "attachments_removed_after_upload" CHECK ("attachments"."removed_at" >= "attachments"."uploaded_at")
);
--> statement-breakpoint
CREATE INDEX "attachments_admission_interview_index" ON "attachments" USING btree ("admission_interview_id");--> statement-breakpoint
CREATE INDEX "attachments_physical_evaluation_index" ON "attachments" USING btree ("physical_evaluation_id");