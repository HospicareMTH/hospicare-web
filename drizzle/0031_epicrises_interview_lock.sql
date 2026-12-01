-- RN-05 y RF-ENT-04/05: admissions no puede usar guests, así que la entrevista se bloquea acá.
-- FOR SHARE espera a que termine una emisión en curso del mismo huésped y lee su cierre ya guardado.
CREATE FUNCTION "reject_closed_admission_interview_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "closing_epicrisis_id" uuid;
BEGIN
  SELECT "active_epicrisis_id" INTO "closing_epicrisis_id"
  FROM "guests"
  WHERE "admission_interview_id" = OLD."id"
    AND "annulled_at" IS NULL
  FOR SHARE;
  IF "closing_epicrisis_id" IS NOT NULL THEN
    RAISE EXCEPTION 'admission interview belongs to a guest with an active epicrisis'
      USING ERRCODE = 'HC005';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "admission_interviews_closed_guest_lock" BEFORE UPDATE ON "admission_interviews"
FOR EACH ROW EXECUTE FUNCTION "reject_closed_admission_interview_change"();
