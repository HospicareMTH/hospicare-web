CREATE TABLE "medical_order_clarifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"medical_order_id" uuid NOT NULL,
	"author_user_id" text,
	"signature" text NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "medical_order_clarifications_text_length" CHECK (char_length("medical_order_clarifications"."text") between 10 and 5000),
	CONSTRAINT "medical_order_clarifications_signature_present" CHECK (char_length("medical_order_clarifications"."signature") > 0)
);
--> statement-breakpoint
CREATE TABLE "medical_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"guest_id" uuid NOT NULL,
	"author_user_id" text,
	"signature" text NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"editable_until" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"annulled_at" timestamp with time zone,
	"annulment_reason" text,
	CONSTRAINT "medical_orders_text_length" CHECK (char_length("medical_orders"."text") between 10 and 10000),
	CONSTRAINT "medical_orders_signature_present" CHECK (char_length("medical_orders"."signature") > 0),
	CONSTRAINT "medical_orders_editable_until_after_creation" CHECK ("medical_orders"."editable_until" >= "medical_orders"."created_at"),
	CONSTRAINT "medical_orders_annulment_completeness" CHECK (("medical_orders"."annulled_at" is null) = ("medical_orders"."annulment_reason" is null)),
	CONSTRAINT "medical_orders_annulment_reason_length" CHECK (char_length("medical_orders"."annulment_reason") between 10 and 500)
);
--> statement-breakpoint
ALTER TABLE "system_settings" DROP CONSTRAINT "system_settings_key_values";--> statement-breakpoint
CREATE INDEX "medical_order_clarifications_medical_order_index" ON "medical_order_clarifications" USING btree ("medical_order_id","created_at");--> statement-breakpoint
CREATE INDEX "medical_orders_guest_created_at_index" ON "medical_orders" USING btree ("guest_id","created_at");--> statement-breakpoint
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_medical_order_edit_window_format" CHECK ("system_settings"."key" <> 'medical_order_edit_window' or "system_settings"."value" = '{"mode": "immediate"}'::jsonb or (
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
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_medical_order_template_format" CHECK ("system_settings"."key" <> 'medical_order_template' or (jsonb_typeof("system_settings"."value") = 'string' and char_length("system_settings"."value" #>> '{}') <= 10000));--> statement-breakpoint
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_key_values" CHECK ("system_settings"."key" in ('last_clinical_record_number', 'daily_evolution_edit_window', 'epicrisis_edit_window', 'medical_order_edit_window', 'medical_order_template'));