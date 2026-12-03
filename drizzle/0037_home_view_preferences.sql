CREATE TABLE "home_view_preferences" (
	"user_id" text PRIMARY KEY NOT NULL,
	"hidden_blocks" text[] DEFAULT '{}'::text[] NOT NULL,
	"weekly_activity_view" text DEFAULT 'numbers' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "home_view_preferences_hidden_blocks_known" CHECK ("home_view_preferences"."hidden_blocks" <@ array['weekly_activity', 'guests_in_care', 'pending_interviews']::text[]),
	CONSTRAINT "home_view_preferences_weekly_activity_view_known" CHECK ("home_view_preferences"."weekly_activity_view" in ('numbers', 'chart'))
);
--> statement-breakpoint
ALTER TABLE "home_view_preferences" ADD CONSTRAINT "home_view_preferences_user_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE no action;--> statement-breakpoint
-- RF-DAS-03 y RN-20: cada cambio de la vista del inicio queda en el registro de actividad.
CREATE TRIGGER "home_view_preferences_audit" AFTER INSERT OR UPDATE OR DELETE ON "home_view_preferences"
FOR EACH ROW EXECUTE FUNCTION "audit_row_change"('home_view_preference', 'user_id', 'user_id');
