import { z } from "zod";

import { requiredTextSchema } from "@/platform/field-validation";

import { MEDICAL_ORDER_TEXT_LIMITS } from "./tables";

export const medicalOrderSchema = z.object({
  text: requiredTextSchema("La indicación", MEDICAL_ORDER_TEXT_LIMITS),
});

export type MedicalOrderInput = z.input<typeof medicalOrderSchema>;

export const MEDICAL_ORDER_CLARIFICATION_LABEL = "Nota aclaratoria";
