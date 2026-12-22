CREATE TABLE "team_meeting_clarifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_meeting_id" uuid NOT NULL,
	"author_user_id" text,
	"signature" text NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "team_meeting_clarifications_text_length" CHECK (char_length("team_meeting_clarifications"."text") between 10 and 5000),
	CONSTRAINT "team_meeting_clarifications_signature_present" CHECK (char_length("team_meeting_clarifications"."signature") > 0)
);
--> statement-breakpoint
CREATE TABLE "team_meetings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"guest_id" uuid NOT NULL,
	"author_user_id" text,
	"signature" text NOT NULL,
	"meeting_date" date NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"editable_until" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"annulled_at" timestamp with time zone,
	"annulment_reason" text,
	CONSTRAINT "team_meetings_text_length" CHECK (char_length("team_meetings"."text") between 10 and 10000),
	CONSTRAINT "team_meetings_signature_present" CHECK (char_length("team_meetings"."signature") > 0),
	CONSTRAINT "team_meetings_editable_until_after_creation" CHECK ("team_meetings"."editable_until" >= "team_meetings"."created_at"),
	CONSTRAINT "team_meetings_annulment_completeness" CHECK (("team_meetings"."annulled_at" is null) = ("team_meetings"."annulment_reason" is null)),
	CONSTRAINT "team_meetings_annulment_reason_length" CHECK (char_length("team_meetings"."annulment_reason") between 10 and 500)
);
--> statement-breakpoint
ALTER TABLE "system_settings" DROP CONSTRAINT "system_settings_key_values";--> statement-breakpoint
CREATE INDEX "team_meeting_clarifications_team_meeting_index" ON "team_meeting_clarifications" USING btree ("team_meeting_id","created_at");--> statement-breakpoint
CREATE INDEX "team_meetings_guest_meeting_date_index" ON "team_meetings" USING btree ("guest_id","meeting_date","created_at");--> statement-breakpoint
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_team_meeting_edit_window_format" CHECK ("system_settings"."key" <> 'team_meeting_edit_window' or "system_settings"."value" = '{"mode": "immediate"}'::jsonb or (
        "system_settings"."value" ->> 'mode' = 'duration'
        and ("system_settings"."value" - 'mode' - 'amount' - 'unit') = '{}'::jsonb
        and jsonb_typeof("system_settings"."value" -> 'amount') = 'number'
        and ("system_settings"."value" ->> 'amount') ~ '^[1-9][0-9]*$'
        and (
          ("system_settings"."value" ->> 'unit' = 'minutes' and ("system_settings"."value" ->> 'amount')::numeric <= 43200)
          or ("system_settings"."value" ->> 'unit' = 'hours' and ("system_settings"."value" ->> 'amount')::numeric <= 720)
          or ("system_settings"."value" ->> 'unit' = 'days' and ("system_settings"."value" ->> 'amount')::numeric <= 30)
        )
      ));--> statement-breakpoint
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_key_values" CHECK ("system_settings"."key" in ('last_clinical_record_number', 'daily_evolution_edit_window', 'epicrisis_edit_window', 'medical_order_edit_window', 'medical_order_template', 'team_meeting_edit_window'));