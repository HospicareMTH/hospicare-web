ALTER TABLE "epicrises" ADD CONSTRAINT "epicrises_guest_fk" FOREIGN KEY ("guest_id") REFERENCES "public"."guests"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "epicrises" ADD CONSTRAINT "epicrises_health_insurance_fk" FOREIGN KEY ("health_insurance_option_id") REFERENCES "public"."catalog_options"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "epicrises" ADD CONSTRAINT "epicrises_created_by_user_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "epicrises" ADD CONSTRAINT "epicrises_updated_by_user_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "epicrises" ADD CONSTRAINT "epicrises_annulled_by_user_fk" FOREIGN KEY ("annulled_by_user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "epicrisis_sedation_medications" ADD CONSTRAINT "epicrisis_sedation_medications_option_fk" FOREIGN KEY ("option_id") REFERENCES "public"."catalog_options"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "epicrisis_sedation_reasons" ADD CONSTRAINT "epicrisis_sedation_reasons_option_fk" FOREIGN KEY ("option_id") REFERENCES "public"."catalog_options"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "epicrises_id_guest_unique" ON "epicrises" USING btree ("id", "guest_id");
--> statement-breakpoint
ALTER TABLE "guests" ADD CONSTRAINT "guests_active_epicrisis_fk" FOREIGN KEY ("active_epicrisis_id", "id") REFERENCES "public"."epicrises"("id", "guest_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
UPDATE "catalog_options" SET "system_key" = 'epicrisis_sedation_reason_other'
WHERE "catalog" = 'epicrisis_sedation_reason' AND "is_system" AND "label" = 'Otro';
--> statement-breakpoint
INSERT INTO "system_settings" ("key", "value") VALUES ('epicrisis_edit_window', '{"mode": "duration", "amount": 24, "unit": "hours"}');
--> statement-breakpoint
CREATE FUNCTION "audit_epicrisis_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "previous_row" jsonb;
  "next_row" jsonb := to_jsonb(NEW);
  "action_name" text := 'epicrisis.updated';
  "operation_name" "audit_operation" := 'update';
BEGIN
  IF TG_OP = 'INSERT' THEN
    "action_name" := 'epicrisis.created';
    "operation_name" := 'create';
  ELSE
    "previous_row" := to_jsonb(OLD);
    IF "previous_row" = "next_row" THEN
      RETURN NULL;
    END IF;
    IF OLD."annulled_at" IS NULL AND NEW."annulled_at" IS NOT NULL THEN
      "action_name" := 'epicrisis.annulled';
      "operation_name" := 'delete';
    END IF;
  END IF;

  INSERT INTO "audit_log" (
    "action", "operation", "resource", "resource_id", "actor_user_id",
    "status", "previous_value", "new_value"
  ) VALUES (
    "action_name", "operation_name", 'epicrisis', NEW."id"::text,
    "audit_actor_user_id"(), 'success', "previous_row", "next_row"
  );
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "epicrises_audit" AFTER INSERT OR UPDATE ON "epicrises"
FOR EACH ROW EXECUTE FUNCTION "audit_epicrisis_change"();
--> statement-breakpoint
CREATE TRIGGER "epicrisis_sedation_medications_audit" AFTER INSERT OR UPDATE OR DELETE ON "epicrisis_sedation_medications"
FOR EACH ROW EXECUTE FUNCTION "audit_row_change"('epicrisis_sedation_medication', 'epicrisis_id', '');
--> statement-breakpoint
CREATE TRIGGER "epicrisis_sedation_reasons_audit" AFTER INSERT OR UPDATE OR DELETE ON "epicrisis_sedation_reasons"
FOR EACH ROW EXECUTE FUNCTION "audit_row_change"('epicrisis_sedation_reason', 'epicrisis_id', '');
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "audit_guest_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "previous_row" jsonb;
  "next_row" jsonb := to_jsonb(NEW);
  "action_name" text := 'guest.updated';
  "operation_name" "audit_operation" := 'update';
BEGIN
  IF TG_OP = 'INSERT' THEN
    "action_name" := CASE NEW."origin"
      WHEN 'admission' THEN 'guest.created_from_admission'
      ELSE 'guest.created_manually'
    END;
    "operation_name" := 'create';
  ELSE
    "previous_row" := to_jsonb(OLD);
    -- El cierre por epicrisis ya consta en la entrada de la epicrisis emitida o anulada.
    IF ("previous_row" - 'active_epicrisis_id') = ("next_row" - 'active_epicrisis_id') THEN
      RETURN NULL;
    END IF;
    IF OLD."annulled_at" IS NULL AND NEW."annulled_at" IS NOT NULL THEN
      "action_name" := 'guest.annulled';
      "operation_name" := 'delete';
    END IF;
  END IF;

  INSERT INTO "audit_log" (
    "action", "operation", "resource", "resource_id", "actor_user_id",
    "status", "previous_value", "new_value"
  ) VALUES (
    "action_name", "operation_name", 'guest', NEW."id"::text,
    "audit_actor_user_id"(), 'success', "previous_row", "next_row"
  );
  RETURN NULL;
END;
$$;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'hospicare_app') THEN
    REVOKE DELETE, TRUNCATE ON "epicrises" FROM hospicare_app;
    REVOKE TRUNCATE ON "epicrisis_sedation_medications" FROM hospicare_app;
    REVOKE TRUNCATE ON "epicrisis_sedation_reasons" FROM hospicare_app;
  END IF;
END;
$$;
