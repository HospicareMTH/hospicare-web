ALTER TABLE "team_meetings" ADD CONSTRAINT "team_meetings_guest_fk" FOREIGN KEY ("guest_id") REFERENCES "public"."guests"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "team_meetings" ADD CONSTRAINT "team_meetings_author_user_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "team_meeting_clarifications" ADD CONSTRAINT "team_meeting_clarifications_team_meeting_fk" FOREIGN KEY ("team_meeting_id") REFERENCES "public"."team_meetings"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "team_meeting_clarifications" ADD CONSTRAINT "team_meeting_clarifications_author_user_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE no action;
--> statement-breakpoint
INSERT INTO "system_settings" ("key", "value") VALUES ('team_meeting_edit_window', '{"mode": "duration", "amount": 24, "unit": "hours"}');
--> statement-breakpoint
CREATE FUNCTION "audit_team_meeting_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "previous_row" jsonb;
  "next_row" jsonb := to_jsonb(NEW);
  "action_name" text := 'team_meeting.updated';
  "operation_name" "audit_operation" := 'update';
BEGIN
  IF TG_OP = 'INSERT' THEN
    "action_name" := 'team_meeting.created';
    "operation_name" := 'create';
  ELSE
    "previous_row" := to_jsonb(OLD);
    IF "previous_row" = "next_row" THEN
      RETURN NULL;
    END IF;
    IF OLD."annulled_at" IS NULL AND NEW."annulled_at" IS NOT NULL THEN
      "action_name" := 'team_meeting.annulled';
      "operation_name" := 'delete';
    END IF;
  END IF;

  INSERT INTO "audit_log" (
    "action", "operation", "resource", "resource_id", "actor_user_id",
    "status", "previous_value", "new_value"
  ) VALUES (
    "action_name", "operation_name", 'team_meeting', NEW."id"::text,
    "audit_actor_user_id"(), 'success', "previous_row", "next_row"
  );
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "team_meetings_audit" AFTER INSERT OR UPDATE ON "team_meetings"
FOR EACH ROW EXECUTE FUNCTION "audit_team_meeting_change"();
--> statement-breakpoint
CREATE TRIGGER "team_meeting_clarifications_audit" AFTER INSERT ON "team_meeting_clarifications"
FOR EACH ROW EXECUTE FUNCTION "audit_row_change"('team_meeting_clarification', 'id', '');
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'hospicare_app') THEN
    REVOKE DELETE, TRUNCATE ON "team_meetings" FROM hospicare_app;
    REVOKE UPDATE, DELETE, TRUNCATE ON "team_meeting_clarifications" FROM hospicare_app;
  END IF;
END;
$$;
