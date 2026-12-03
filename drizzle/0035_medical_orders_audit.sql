ALTER TABLE "medical_orders" ADD CONSTRAINT "medical_orders_guest_fk" FOREIGN KEY ("guest_id") REFERENCES "public"."guests"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "medical_orders" ADD CONSTRAINT "medical_orders_author_user_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "medical_order_clarifications" ADD CONSTRAINT "medical_order_clarifications_medical_order_fk" FOREIGN KEY ("medical_order_id") REFERENCES "public"."medical_orders"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "medical_order_clarifications" ADD CONSTRAINT "medical_order_clarifications_author_user_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE no action;
--> statement-breakpoint
INSERT INTO "system_settings" ("key", "value") VALUES
  ('medical_order_edit_window', '{"mode": "duration", "amount": 24, "unit": "hours"}'),
  ('medical_order_template', to_jsonb($plantilla$GENERALES:
1. Controlar signos vitales en cada turno y según necesidad.
2. Evaluar y controlar síntomas de dolor, náuseas, vómitos, disnea, boca seca, somnolencia, apetito, insomnio.
3. Cuidado de la piel y mucosas. Pasar cremas hidratantes.
4. Rotar y disminuir puntos de apoyo para evitar escaras.
5. Higiene y confort según plan de cuidados.
6. Control de diuresis para evitar globo vesical. Avisarle al médico y colocarle sonda vesical según indicación.
7. Picosulfato (estimulante)20 gotas cada 12 hs con o sin le hidróxido de magnesio (ablandador) y especial atención en el control de la constipación.
8. Si al 3° día catarsis negativa: -Si bolo fecal: hacer enemol.
-No bolo fecal: Polietilenglicol:1 sobre/noche.
9. Detección precoz de confusión y delirio: realizar CAM y avisar al médico.
10. Detección precoz de sufrimiento emocional y espiritual (Avisar al equipo terapéutico
11. Control con HGT en caso de: huésped diabético, uso de corticoides, sudoración y confusión. Avisar al médico para indicar tratamiento y correcciones en caso de hiperglucemias.
12. Esquema de corrección; sólo con Insulina corriente: 150-200 mg/dl: 3 UI / 201-250 mg/dl: 6 UI / 251-300 mg/dl: 9 UI / Mayor a 300-350 avisar al médico.
13. Cuando el paciente no traga o está en agonía ajustar indicaciones a la vía subcutánea según indicación médica.
14. Anotar fecha de colocación de catéteres y/o sondas
15. Cuidados de la boca:
-Prevenir y controlar micosis (muguet: placas blancas). Higiene de prótesis.
-Si es necesario: nistatina suspensión: 5cc c/4 o 6 horas y no tomar líquidos ni comida 30 minutos.
-Higienizar con cepillado suave o hisopo con crema dental. Buches con agua o te de manzanilla o bicarbonato.
-Evitar boca seca y úlceras bucales: infusión de manzanilla fría: mantenerla durante minutos pasándola por toda la cavidad oral y escupir.
16. BOCA DOLOROSA:
-Hidroxido de Aluminio (HA) + Lidocaína viscosa al 2% en partes iguales (PI)
-Difenhidramida 0,25 % + HA + Lidocaína viscosa al 2% en PI.
-Nistatina + Difenhidramida 0,25 % + HA + Lidocaína viscosa al 2% en partes iguales.

VIA SUBCUTANEA: (Hipodermoclisis)
1. Rotular fecha de colocación
2. Agujas de tipo mariposa (Butterfly), diámetro 21G, 23G o 25G.
3. Fijarla y cubrirla con un apósito transparente, para poder inspeccionar fácilmente el sitio de punción dos veces al día: reacciones locales, salida accidental de la aguja, extravasación de líquido.
4. Se recomienda no administrar en zonas irradiadas, infectadas, edematosas o infiltradas por un tumor.
5. La duración se aconseja que sea de 3-4 días (máximo de 7 días)
6. Colocar la vía de hidratación separada de la vía de administración de medicamentos.
7. La dexametasona es preferible su administración separada de otros medicamentos.
8. Omeprazol 40mg. (diluido en 50ml. de SF a pasar en 2 horas)
9. Medicación contraindicada: Diazepan, Cloruro de potasio, Clorpromazina (Ampliactil), Solución Dextrosa al 5 % sola.

10. Medicaciones compatibles:
-Furosemida en combinación con metoclopramida, haloperidol y morfina
-Levomepromazina en combinación con morfina sola o combinada con midazolam.

11. Medicaciones incompatibles para administrar juntos por vía subcutánea:
-Dexametasona/Midazolam/Haloperidol
-Morfina/Tramadol (no se aconseja)

12. Combinaciones 4 fármacos compatibles por vía SC/Continua: diluir SF 0,9%
-Morfina/Midazolam/Haloperidol/Metoclopramida
-Morfina/Midazolam/Haloperidol/Hioscina
-Morfina/Midazolam/Hioscina/Metoclopramida
-Morfina/Hioscina/Haloperidol/Metoclopramida
13. Combinaciones 5 fármacos compatibles por vía subcutánea: en SF 0,9%
-Morfina/Midazolam/Haloperidol/Hioscina/Metoclopramida
SOLUCIONES: Gotero calibrado: 20 gotas/1ml (o lo que indique el farmacéutico).
-Morfina 1% (porciento): 10 mg/ml: 20 gotas
-Morfina 2%: 20 mg/ml: 20 gotas
-Morfina 3%: 30 mg/ml: 20 gotas
-Morfina 10 %o (por mil): 10 mg/ml: 20 gotas
-Morfina 2 %o (por mil): 2 mg/ml: 20 gotas
-Dexametasona 8 %o (por mil): 8 mg/ml: 20 gotas$plantilla$::text));
--> statement-breakpoint
CREATE FUNCTION "audit_medical_order_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  "previous_row" jsonb;
  "next_row" jsonb := to_jsonb(NEW);
  "action_name" text := 'medical_order.updated';
  "operation_name" "audit_operation" := 'update';
BEGIN
  IF TG_OP = 'INSERT' THEN
    "action_name" := 'medical_order.created';
    "operation_name" := 'create';
  ELSE
    "previous_row" := to_jsonb(OLD);
    IF "previous_row" = "next_row" THEN
      RETURN NULL;
    END IF;
    IF OLD."annulled_at" IS NULL AND NEW."annulled_at" IS NOT NULL THEN
      "action_name" := 'medical_order.annulled';
      "operation_name" := 'delete';
    END IF;
  END IF;

  INSERT INTO "audit_log" (
    "action", "operation", "resource", "resource_id", "actor_user_id",
    "status", "previous_value", "new_value"
  ) VALUES (
    "action_name", "operation_name", 'medical_order', NEW."id"::text,
    "audit_actor_user_id"(), 'success', "previous_row", "next_row"
  );
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "medical_orders_audit" AFTER INSERT OR UPDATE ON "medical_orders"
FOR EACH ROW EXECUTE FUNCTION "audit_medical_order_change"();
--> statement-breakpoint
CREATE TRIGGER "medical_order_clarifications_audit" AFTER INSERT ON "medical_order_clarifications"
FOR EACH ROW EXECUTE FUNCTION "audit_row_change"('medical_order_clarification', 'id', '');
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'hospicare_app') THEN
    REVOKE DELETE, TRUNCATE ON "medical_orders" FROM hospicare_app;
    REVOKE UPDATE, DELETE, TRUNCATE ON "medical_order_clarifications" FROM hospicare_app;
  END IF;
END;
$$;
