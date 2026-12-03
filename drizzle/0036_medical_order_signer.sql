ALTER TABLE "medical_orders" ADD COLUMN "signer_name" text;--> statement-breakpoint
ALTER TABLE "medical_orders" ADD COLUMN "signer_license_number" text;--> statement-breakpoint
-- RN-08: una indicación anterior toma el nombre de la cuenta de quien la registró; sin cuenta, la migración se detiene.
UPDATE "medical_orders" SET "signer_name" = "users"."name"
FROM "users"
WHERE "users"."id" = "medical_orders"."author_user_id";--> statement-breakpoint
ALTER TABLE "medical_orders" ALTER COLUMN "signer_name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "medical_orders" ADD CONSTRAINT "medical_orders_signer_name_present" CHECK (char_length("medical_orders"."signer_name") > 0);
