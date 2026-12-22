-- El contador técnico cambia en cada ingreso, que ya consta como sesión iniciada: solo se registran altas y bajas.
CREATE FUNCTION "audit_passkey_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "hidden_columns" text[] := ARRAY['public_key', 'credential_id', 'counter'];
  "changed_passkey" "passkeys";
BEGIN
  IF TG_OP = 'INSERT' THEN
    "changed_passkey" := NEW;
  ELSE
    "changed_passkey" := OLD;
  END IF;

  INSERT INTO "audit_log" (
    "action", "operation", "resource", "resource_id", "actor_user_id",
    "target_user_id", "status", "previous_value", "new_value"
  ) VALUES (
    CASE WHEN TG_OP = 'INSERT' THEN 'passkey.created' ELSE 'passkey.deleted' END,
    'security', 'passkey', "changed_passkey"."id",
    COALESCE("audit_actor_user_id"(), "audit_existing_user_id"("changed_passkey"."user_id")),
    "audit_existing_user_id"("changed_passkey"."user_id"), 'success',
    CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) - "hidden_columns" END,
    CASE WHEN TG_OP = 'INSERT' THEN to_jsonb(NEW) - "hidden_columns" END
  );
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "passkeys_audit" AFTER INSERT OR DELETE ON "passkeys"
FOR EACH ROW EXECUTE FUNCTION "audit_passkey_change"();
