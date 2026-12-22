"use client";

import { FingerPrintIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import { PasswordInput } from "@/components/shared/password-input";
import { RequiredFieldLabel } from "@/components/shared/required-field-label";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { authClient } from "../auth-client";
import { getSafeDestination } from "../redirect-destination";
import { PASSWORD_RECOVERY_PATH, TWO_FACTOR_PATH } from "../../routes";
import { ACCESS_REVOKED_ERROR_CODE } from "../schemas";
import {
  PUBLIC_FIELD_CONTROL_CLASS_NAME,
  PUBLIC_FIELD_LABEL_CLASS_NAME,
  PUBLIC_PASSWORD_GROUP_CLASS_NAME,
  PUBLIC_PASSWORD_INPUT_CLASS_NAME,
  PUBLIC_PRIMARY_BUTTON_CLASS_NAME,
  PUBLIC_SECONDARY_BUTTON_CLASS_NAME,
} from "./public-styles";

const INVALID_CREDENTIALS_STATUS = 401;
const TOO_MANY_REQUESTS_STATUS = 429;

const UNKNOWN_DEVICE_ERROR_CODE = "PASSKEY_NOT_FOUND";
const DEVICE_CONFIRMATION_ERROR_CODES = new Set([
  "AUTH_CANCELLED",
  "AUTHENTICATION_FAILED",
  "CHALLENGE_NOT_FOUND",
  "ERROR_CEREMONY_ABORTED",
  "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
]);

const SIGN_IN_ERROR_MESSAGES = {
  unknownDevice:
    "Este dispositivo no está registrado en Hospicare. Entrá con tu contraseña y agregalo desde Mi cuenta.",
  deviceNotConfirmed:
    "No se confirmó tu huella o tu rostro. Probá de nuevo o entrá con tu contraseña.",
  deviceNotSupported:
    "Este navegador no permite entrar con huella o rostro. Entrá con tu contraseña.",
  invalidCredentials: "El correo o la contraseña no son correctos.",
  accessRevoked: "Tu acceso está suspendido. Contactá a un administrador.",
  tooManyAttempts:
    "Hiciste demasiados intentos. Esperá un minuto y volvé a probar.",
  unavailable: "No pudimos iniciar sesión. Probá de nuevo en unos minutos.",
};

function describeSignInError({
  status,
  code,
}: {
  status: number;
  code?: string;
}): string {
  if (code === ACCESS_REVOKED_ERROR_CODE) {
    return SIGN_IN_ERROR_MESSAGES.accessRevoked;
  }
  if (code === UNKNOWN_DEVICE_ERROR_CODE) {
    return SIGN_IN_ERROR_MESSAGES.unknownDevice;
  }
  if (code && DEVICE_CONFIRMATION_ERROR_CODES.has(code)) {
    return SIGN_IN_ERROR_MESSAGES.deviceNotConfirmed;
  }
  if (status === INVALID_CREDENTIALS_STATUS) {
    return SIGN_IN_ERROR_MESSAGES.invalidCredentials;
  }
  if (status === TOO_MANY_REQUESTS_STATUS) {
    return SIGN_IN_ERROR_MESSAGES.tooManyAttempts;
  }
  return SIGN_IN_ERROR_MESSAGES.unavailable;
}

export function SignInForm({ labelledBy }: { labelledBy: string }) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setIsSubmitting(true);

    try {
      const { data, error } = await authClient.signIn.email({
        email: String(formData.get("email")),
        password: String(formData.get("password")),
      });
      if (error) {
        toast.error(describeSignInError(error));
        setIsSubmitting(false);
        return;
      }
      if (data && "twoFactorRedirect" in data) {
        router.replace(`${TWO_FACTOR_PATH}${window.location.search}`);
        return;
      }
    } catch (error) {
      console.error("El inicio de sesión no pudo completarse.", error);
      toast.error(SIGN_IN_ERROR_MESSAGES.unavailable);
      setIsSubmitting(false);
      return;
    }

    openRequestedScreen();
  }

  function openRequestedScreen() {
    router.replace(getSafeDestination(window.location.search));
    router.refresh();
  }

  async function signInWithDevice() {
    if (!browserSupportsWebAuthn()) {
      toast.error(SIGN_IN_ERROR_MESSAGES.deviceNotSupported);
      return;
    }
    setIsSubmitting(true);
    try {
      const { error } = await authClient.signIn.passkey();
      if (error) {
        toast.error(describeSignInError(error));
        setIsSubmitting(false);
        return;
      }
    } catch (error) {
      console.error("El ingreso con huella o rostro no se completó.", error);
      toast.error(SIGN_IN_ERROR_MESSAGES.unavailable);
      setIsSubmitting(false);
      return;
    }

    openRequestedScreen();
  }

  return (
    <form aria-labelledby={labelledBy} onSubmit={signIn}>
      <FieldGroup>
        <Field>
          <RequiredFieldLabel
            htmlFor="sign-in-email"
            className={PUBLIC_FIELD_LABEL_CLASS_NAME}
          >
            Correo electrónico
          </RequiredFieldLabel>
          <Input
            id="sign-in-email"
            name="email"
            type="email"
            autoComplete="username"
            required
            className={PUBLIC_FIELD_CONTROL_CLASS_NAME}
          />
        </Field>
        <Field>
          <RequiredFieldLabel
            htmlFor="sign-in-password"
            className={PUBLIC_FIELD_LABEL_CLASS_NAME}
          >
            Contraseña
          </RequiredFieldLabel>
          <PasswordInput
            id="sign-in-password"
            name="password"
            autoComplete="current-password"
            required
            className={PUBLIC_PASSWORD_GROUP_CLASS_NAME}
            inputClassName={PUBLIC_PASSWORD_INPUT_CLASS_NAME}
          />
        </Field>
        <Button
          type="submit"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
          className={PUBLIC_PRIMARY_BUTTON_CLASS_NAME}
        >
          {isSubmitting ? "Ingresando…" : "Ingresar"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={signInWithDevice}
          disabled={isSubmitting}
          className={PUBLIC_SECONDARY_BUTTON_CLASS_NAME}
        >
          <HugeiconsIcon
            icon={FingerPrintIcon}
            className="size-5"
            aria-hidden="true"
          />
          Entrar con huella o rostro
        </Button>
        <Button asChild variant="link" className="h-11 text-base">
          <Link href={PASSWORD_RECOVERY_PATH}>¿Olvidaste tu contraseña?</Link>
        </Button>
      </FieldGroup>
    </form>
  );
}
