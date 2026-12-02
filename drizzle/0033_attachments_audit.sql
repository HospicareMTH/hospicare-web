ALTER TABLE "attachments" ADD CONSTRAINT "attachments_admission_interview_fk" FOREIGN KEY ("admission_interview_id") REFERENCES "public"."admission_interviews"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_physical_evaluation_fk" FOREIGN KEY ("physical_evaluation_id") REFERENCES "public"."physical_admission_evaluations"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_uploaded_by_user_fk" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_removed_by_user_fk" FOREIGN KEY ("removed_by_user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "attachment_uploads" ADD CONSTRAINT "attachment_uploads_admission_interview_fk" FOREIGN KEY ("admission_interview_id") REFERENCES "public"."admission_interviews"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "attachment_uploads" ADD CONSTRAINT "attachment_uploads_physical_evaluation_fk" FOREIGN KEY ("physical_evaluation_id") REFERENCES "public"."physical_admission_evaluations"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "attachment_uploads" ADD CONSTRAINT "attachment_uploads_requested_by_user_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE no action;
--> statement-breakpoint
CREATE FUNCTION "audit_attachment_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "previous_row" jsonb;
  "action_name" text := 'attachment.uploaded';
  "operation_name" "audit_operation" := 'create';
BEGIN
  IF TG_OP = 'UPDATE' THEN
    -- La aplicación solo puede eliminar; el resto de los cambios los hace la base al eliminar un usuario.
    IF NOT (OLD."removed_at" IS NULL AND NEW."removed_at" IS NOT NULL) THEN
      RETURN NULL;
    END IF;
    "previous_row" := to_jsonb(OLD);
    "action_name" := 'attachment.removed';
    "operation_name" := 'delete';
  END IF;

  INSERT INTO "audit_log" (
    "action", "operation", "resource", "resource_id", "actor_user_id",
    "status", "previous_value", "new_value"
  ) VALUES (
    "action_name", "operation_name", 'attachment', NEW."id"::text,
    "audit_actor_user_id"(), 'success', "previous_row", to_jsonb(NEW)
  );
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "attachments_audit" AFTER INSERT OR UPDATE ON "attachments"
FOR EACH ROW EXECUTE FUNCTION "audit_attachment_change"();
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'hospicare_app') THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON "attachments" FROM hospicare_app;
    GRANT UPDATE ("removed_at", "removed_by_user_id") ON "attachments" TO hospicare_app;
    REVOKE UPDATE, DELETE, TRUNCATE ON "attachment_uploads" FROM hospicare_app;
    GRANT UPDATE ("completed_at") ON "attachment_uploads" TO hospicare_app;
  END IF;
END;
$$;
