import { z } from "zod";

import { requiredTextSchema } from "@/platform/field-validation";

import {
  MEDICAL_ORDER_CLARIFICATION_TEXT_LIMITS,
  MEDICAL_ORDER_TEXT_LIMITS,
} from "./tables";

export const medicalOrderSchema = z.object({
  text: requiredTextSchema("La indicación", MEDICAL_ORDER_TEXT_LIMITS),
});

export type MedicalOrderInput = z.input<typeof medicalOrderSchema>;

export const medicalOrderClarificationSchema = z.object({
  text: requiredTextSchema(
    "La nota aclaratoria",
    MEDICAL_ORDER_CLARIFICATION_TEXT_LIMITS,
  ),
});

export type MedicalOrderClarificationInput = z.input<
  typeof medicalOrderClarificationSchema
>;

export const medicalOrderIdSchema = z.uuid();

export const MEDICAL_ORDER_CLARIFICATION_LABEL = "Nota aclaratoria";
