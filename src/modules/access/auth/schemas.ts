import { z } from "zod";

import {
  hasMatchingConfirmation,
  passwordMismatch,
  passwordSchema,
} from "../schemas";

export const ACCESS_REVOKED_ERROR_CODE = "ACCESS_REVOKED";

export const EMAIL_NOT_VERIFIED_ERROR_CODE = "EMAIL_NOT_VERIFIED";

export const PASSKEY_NAME_MAX_LENGTH = 80;

export const passkeyNameSchema = z
  .string()
  .trim()
  .min(1, { error: "Escribí un nombre para el dispositivo." })
  .max(PASSKEY_NAME_MAX_LENGTH, {
    error: `El nombre puede tener hasta ${PASSKEY_NAME_MAX_LENGTH} caracteres.`,
  });

export const passkeyRegistrationBodySchema = z.strictObject({
  response: z.unknown(),
  name: passkeyNameSchema,
  password: z.string(),
});

export const passkeyRemovalBodySchema = z.strictObject({
  id: z.string(),
  password: z.string(),
});

export const passkeySignInBodySchema = z.object({
  response: z.object({ id: z.string() }),
});

export const signInRequestBodySchema = z.object({ email: z.string() });

export const newPasswordSchema = z
  .object({
    token: z.string().min(1, { error: "El enlace no es válido." }),
    password: passwordSchema,
    passwordConfirmation: z.string(),
  })
  .refine(hasMatchingConfirmation, passwordMismatch);

export type NewPasswordInput = z.input<typeof newPasswordSchema>;
