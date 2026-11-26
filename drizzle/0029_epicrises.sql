CREATE TABLE "epicrises" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"guest_id" uuid NOT NULL,
	"guest_first_name" text NOT NULL,
	"guest_last_name" text NOT NULL,
	"guest_dni" text NOT NULL,
	"guest_birth_date" date NOT NULL,
	"guest_age" smallint NOT NULL,
	"reason" text NOT NULL,
	"death_place" text,
	"death_place_detail" text,
	"care_start_date" date NOT NULL,
	"care_end_date" date NOT NULL,
	"follow_up_days" integer NOT NULL,
	"diagnosis_awareness" text NOT NULL,
	"health_insurance_option_id" uuid,
	"health_insurance_label" text,
	"oncological_disease" text,
	"metastasis" text,
	"non_oncological_disease" text,
	"has_lost_follow_up" boolean NOT NULL,
	"has_consultation" boolean NOT NULL,
	"specialist" text,
	"has_multifamily_meetings" boolean NOT NULL,
	"has_family_meeting" boolean NOT NULL,
	"coordinator" text,
	"has_spiritual_assistance" boolean NOT NULL,
	"spiritual_assistant" text,
	"has_psychological_assistance" boolean NOT NULL,
	"psychological_assistant" text,
	"has_opioid_treatment" boolean NOT NULL,
	"opioid_type" text,
	"opioid_demo" text,
	"opioid_route" text,
	"has_medical_emergency" boolean NOT NULL,
	"has_home_nursing" boolean NOT NULL,
	"has_family_care" boolean NOT NULL,
	"has_permanent_nursing" boolean NOT NULL,
	"permanent_nursing_time" text,
	"has_oxygen" boolean NOT NULL,
	"has_secretion_aspiration" boolean NOT NULL,
	"has_orthopedic_bed" boolean NOT NULL,
	"has_air_mattress" boolean NOT NULL,
	"hydration_route" text NOT NULL,
	"has_sedation" boolean NOT NULL,
	"sedation_reason_other_detail" text,
	"comment" text,
	"issuer_name" text NOT NULL,
	"issuer_license_number" text,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"editable_until" timestamp with time zone NOT NULL,
	"annulled_at" timestamp with time zone,
	"annulled_by_user_id" text,
	"annulment_reason" text,
	CONSTRAINT "epicrises_reason_values" CHECK ("epicrises"."reason" in ('discharge', 'death')),
	CONSTRAINT "epicrises_death_place_values" CHECK ("epicrises"."death_place" in ('home', 'hospital', 'hospice', 'other')),
	CONSTRAINT "epicrises_diagnosis_awareness_values" CHECK ("epicrises"."diagnosis_awareness" in ('family_did_not_tell', 'does_not_ask', 'patient_does_not_want', 'not_able_to_receive', 'aware')),
	CONSTRAINT "epicrises_opioid_route_values" CHECK ("epicrises"."opioid_route" in ('iv', 'oral', 'sc')),
	CONSTRAINT "epicrises_hydration_route_values" CHECK ("epicrises"."hydration_route" in ('iv', 'oral', 'sc')),
	CONSTRAINT "epicrises_guest_dni_format" CHECK ("epicrises"."guest_dni" ~ '^[1-9][0-9]{6,7}$'),
	CONSTRAINT "epicrises_guest_age_matches_care_end" CHECK ("epicrises"."guest_age" = date_part('year', age("epicrises"."care_end_date", "epicrises"."guest_birth_date"))),
	CONSTRAINT "epicrises_care_dates_order" CHECK ("epicrises"."care_end_date" >= "epicrises"."care_start_date"),
	CONSTRAINT "epicrises_follow_up_days_match_care_dates" CHECK ("epicrises"."follow_up_days" = "epicrises"."care_end_date" - "epicrises"."care_start_date"),
	CONSTRAINT "epicrises_editable_until_after_creation" CHECK ("epicrises"."editable_until" >= "epicrises"."created_at"),
	CONSTRAINT "epicrises_death_place_dependency" CHECK (("epicrises"."reason" = 'death') = ("epicrises"."death_place" is not null)),
	CONSTRAINT "epicrises_death_place_detail_dependency" CHECK (("epicrises"."death_place" is not distinct from 'other') = ("epicrises"."death_place_detail" is not null)),
	CONSTRAINT "epicrises_health_insurance_label_dependency" CHECK (("epicrises"."health_insurance_option_id" is null) = ("epicrises"."health_insurance_label" is null)),
	CONSTRAINT "epicrises_specialist_dependency" CHECK ("epicrises"."has_consultation" = ("epicrises"."specialist" is not null)),
	CONSTRAINT "epicrises_spiritual_assistant_dependency" CHECK ("epicrises"."has_spiritual_assistance" = ("epicrises"."spiritual_assistant" is not null)),
	CONSTRAINT "epicrises_psychological_assistant_dependency" CHECK ("epicrises"."has_psychological_assistance" = ("epicrises"."psychological_assistant" is not null)),
	CONSTRAINT "epicrises_opioid_dependency" CHECK ((
        "epicrises"."has_opioid_treatment"
        and "epicrises"."opioid_type" is not null
        and "epicrises"."opioid_demo" is not null
        and "epicrises"."opioid_route" is not null
      ) or (
        not "epicrises"."has_opioid_treatment"
        and "epicrises"."opioid_type" is null
        and "epicrises"."opioid_demo" is null
        and "epicrises"."opioid_route" is null
      )),
	CONSTRAINT "epicrises_permanent_nursing_dependency" CHECK ("epicrises"."has_permanent_nursing" = ("epicrises"."permanent_nursing_time" is not null)),
	CONSTRAINT "epicrises_sedation_detail_dependency" CHECK ("epicrises"."has_sedation" or "epicrises"."sedation_reason_other_detail" is null),
	CONSTRAINT "epicrises_issuer_name_present" CHECK (char_length("epicrises"."issuer_name") > 0),
	CONSTRAINT "epicrises_annulment_completeness" CHECK (("epicrises"."annulled_at" is null) = ("epicrises"."annulment_reason" is null)),
	CONSTRAINT "epicrises_annulment_reason_length" CHECK (char_length("epicrises"."annulment_reason") between 10 and 500),
	CONSTRAINT "epicrises_death_place_detail_length" CHECK (char_length("epicrises"."death_place_detail") <= 200),
	CONSTRAINT "epicrises_specialist_length" CHECK (char_length("epicrises"."specialist") <= 200),
	CONSTRAINT "epicrises_coordinator_length" CHECK (char_length("epicrises"."coordinator") <= 200),
	CONSTRAINT "epicrises_spiritual_assistant_length" CHECK (char_length("epicrises"."spiritual_assistant") <= 200),
	CONSTRAINT "epicrises_psychological_assistant_length" CHECK (char_length("epicrises"."psychological_assistant") <= 200),
	CONSTRAINT "epicrises_opioid_type_length" CHECK (char_length("epicrises"."opioid_type") <= 200),
	CONSTRAINT "epicrises_opioid_demo_length" CHECK (char_length("epicrises"."opioid_demo") <= 200),
	CONSTRAINT "epicrises_permanent_nursing_time_length" CHECK (char_length("epicrises"."permanent_nursing_time") <= 200),
	CONSTRAINT "epicrises_sedation_reason_other_detail_length" CHECK (char_length("epicrises"."sedation_reason_other_detail") <= 200),
	CONSTRAINT "epicrises_oncological_disease_length" CHECK (char_length("epicrises"."oncological_disease") <= 2000),
	CONSTRAINT "epicrises_metastasis_length" CHECK (char_length("epicrises"."metastasis") <= 2000),
	CONSTRAINT "epicrises_non_oncological_disease_length" CHECK (char_length("epicrises"."non_oncological_disease") <= 2000),
	CONSTRAINT "epicrises_comment_length" CHECK (char_length("epicrises"."comment") <= 2000)
);
--> statement-breakpoint
CREATE TABLE "epicrisis_sedation_medications" (
	"epicrisis_id" uuid NOT NULL,
	"option_id" uuid NOT NULL,
	"option_label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "epicrisis_sedation_medications_pk" PRIMARY KEY("epicrisis_id","option_id")
);
--> statement-breakpoint
CREATE TABLE "epicrisis_sedation_reasons" (
	"epicrisis_id" uuid NOT NULL,
	"option_id" uuid NOT NULL,
	"option_label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "epicrisis_sedation_reasons_pk" PRIMARY KEY("epicrisis_id","option_id")
);
--> statement-breakpoint
ALTER TABLE "system_settings" DROP CONSTRAINT "system_settings_key_values";--> statement-breakpoint
ALTER TABLE "guests" ADD COLUMN "active_epicrisis_id" uuid;--> statement-breakpoint
ALTER TABLE "epicrisis_sedation_medications" ADD CONSTRAINT "epicrisis_sedation_medications_epicrisis_fk" FOREIGN KEY ("epicrisis_id") REFERENCES "public"."epicrises"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "epicrisis_sedation_reasons" ADD CONSTRAINT "epicrisis_sedation_reasons_epicrisis_fk" FOREIGN KEY ("epicrisis_id") REFERENCES "public"."epicrises"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "epicrises_active_guest_unique" ON "epicrises" USING btree ("guest_id") WHERE "epicrises"."annulled_at" is null;--> statement-breakpoint
CREATE INDEX "epicrises_created_at_index" ON "epicrises" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_epicrisis_edit_window_format" CHECK ("system_settings"."key" <> 'epicrisis_edit_window' or "system_settings"."value" = '{"mode": "immediate"}'::jsonb or (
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
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_key_values" CHECK ("system_settings"."key" in ('last_clinical_record_number', 'daily_evolution_edit_window', 'epicrisis_edit_window'));