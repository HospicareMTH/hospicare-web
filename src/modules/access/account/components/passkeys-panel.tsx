"use client";

import { FingerPrintIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  browserSupportsWebAuthn,
  type PublicKeyCredentialCreationOptionsJSON,
  startRegistration,
  WebAuthnError,
} from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import {
  DIALOG_BUTTON_CLASS_NAME,
  FIELD_CONTROL_CLASS_NAME,
} from "@/components/shared/form-styles";
import { PasswordInput } from "@/components/shared/password-input";
import { RequiredFieldLabel } from "@/components/shared/required-field-label";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";

import { authClient } from "../../auth/auth-client";
import { PASSKEY_NAME_MAX_LENGTH } from "../../auth/schemas";
import {
  ACCOUNT_SECURITY_MESSAGES,
  describeAccountSecurityError,
} from "./account-security-messages";

const ALREADY_REGISTERED_ERROR_CODE =
  "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED";

const DEVICE_MESSAGES = {
  notSupported:
    "Este navegador no permite usar huella o rostro. Probá desde otro navegador o dispositivo.",
  alreadyRegistered: "Este dispositivo ya está agregado.",
  notConfirmed:
    "No se confirmó tu huella o tu rostro, así que no agregamos el dispositivo. Probá de nuevo.",
};

export type RegisteredDevice = { id: string; name: string; addedOn: string };

type Step =
  | { kind: "idle" }
  | { kind: "add" }
  | { kind: "remove"; device: RegisteredDevice };

function describeRegistrationError(error: unknown): string {
  return error instanceof WebAuthnError &&
    error.code === ALREADY_REGISTERED_ERROR_CODE
    ? DEVICE_MESSAGES.alreadyRegistered
    : DEVICE_MESSAGES.notConfirmed;
}

async function confirmOnDevice(
  optionsJSON: PublicKeyCredentialCreationOptionsJSON,
) {
  try {
    return await startRegistration({ optionsJSON });
  } catch (error) {
    toast.error(describeRegistrationError(error));
    return null;
  }
}

async function addDevice(name: string, password: string): Promise<boolean> {
  const confirmation = await authClient.$fetch("/passkey/confirm-password", {
    method: "POST",
    body: { password },
  });
  if (confirmation.error) {
    toast.error(describeAccountSecurityError(confirmation.error));
    return false;
  }
  const options =
    await authClient.$fetch<PublicKeyCredentialCreationOptionsJSON>(
      "/passkey/generate-register-options",
      { method: "GET" },
    );
  if (options.error) {
    toast.error(describeAccountSecurityError(options.error));
    return false;
  }
  const response = await confirmOnDevice(options.data);
  if (!response) {
    return false;
  }
  const { error } = await authClient.$fetch("/passkey/verify-registration", {
    method: "POST",
    body: { response, name, password },
  });
  if (error) {
    toast.error(describeAccountSecurityError(error));
    return false;
  }
  toast.success("Agregaste el dispositivo.");
  return true;
}

async function removeDevice(id: string, password: string): Promise<boolean> {
  const { error } = await authClient.$fetch("/passkey/delete-passkey", {
    method: "POST",
    body: { id, password },
  });
  if (error) {
    toast.error(describeAccountSecurityError(error));
    return false;
  }
  toast.success("Quitaste el dispositivo.");
  return true;
}

function DeviceForm({
  device,
  onDone,
  onCancel,
}: {
  device: RegisteredDevice | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const password = String(formData.get("password"));
    setIsSubmitting(true);
    try {
      const isDone = device
        ? await removeDevice(device.id, password)
        : await addDevice(String(formData.get("name")), password);
      if (isDone) {
        onDone();
      }
    } catch (error) {
      console.error("El cambio de dispositivos no pudo completarse.", error);
      toast.error(ACCOUNT_SECURITY_MESSAGES.unavailable);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="flex max-w-sm flex-col gap-4"
      aria-label={device ? "Quitar dispositivo" : "Agregar este dispositivo"}
    >
      {device ? (
        <p className="text-base">
          Ya no vas a poder entrar con huella o rostro desde «{device.name}».
          Para quitarlo, confirmá con tu contraseña.
        </p>
      ) : (
        <Field>
          <RequiredFieldLabel htmlFor="device-name">
            Nombre del dispositivo
          </RequiredFieldLabel>
          <Input
            id="device-name"
            name="name"
            autoComplete="off"
            required
            autoFocus
            pattern=".*\S.*"
            title="Escribí un nombre para el dispositivo."
            maxLength={PASSKEY_NAME_MAX_LENGTH}
            aria-describedby="device-name-hint"
            className={FIELD_CONTROL_CLASS_NAME}
          />
          <FieldDescription id="device-name-hint">
            Para reconocerlo después. Por ejemplo: Mi celular.
          </FieldDescription>
        </Field>
      )}
      <Field>
        <RequiredFieldLabel htmlFor="device-password">
          Tu contraseña
        </RequiredFieldLabel>
        <PasswordInput
          id="device-password"
          name="password"
          autoComplete="current-password"
          required
          autoFocus={device !== null}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant={device ? "destructive" : "default"}
          disabled={isSubmitting}
          aria-busy={isSubmitting}
          className={DIALOG_BUTTON_CLASS_NAME}
        >
          {device ? "Quitar dispositivo" : "Continuar"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          className={DIALOG_BUTTON_CLASS_NAME}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function DeviceList({
  devices,
  canRemove,
  onRemove,
}: {
  devices: RegisteredDevice[];
  canRemove: boolean;
  onRemove: (device: RegisteredDevice) => void;
}) {
  return (
    <ItemGroup
      aria-label="Dispositivos con huella o rostro"
      className="max-w-md gap-2"
    >
      {devices.map((device) => (
        <Item key={device.id} role="listitem" variant="outline">
          <ItemMedia>
            <HugeiconsIcon
              icon={FingerPrintIcon}
              className="size-5 text-primary"
              aria-hidden="true"
            />
          </ItemMedia>
          <ItemContent className="min-w-0">
            <ItemTitle className="text-base wrap-anywhere">
              {device.name}
            </ItemTitle>
            <ItemDescription>Agregado el {device.addedOn}</ItemDescription>
          </ItemContent>
          {canRemove && (
            <ItemActions>
              <Button
                type="button"
                variant="outline"
                onClick={() => onRemove(device)}
                aria-label={`Quitar ${device.name}`}
                className={`${DIALOG_BUTTON_CLASS_NAME} text-destructive`}
              >
                Quitar
              </Button>
            </ItemActions>
          )}
        </Item>
      ))}
    </ItemGroup>
  );
}

export function PasskeysPanel({
  isEmailVerified,
  devices,
}: {
  isEmailVerified: boolean;
  devices: RegisteredDevice[];
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const backToIdle = () => setStep({ kind: "idle" });

  function startAdding() {
    if (!browserSupportsWebAuthn()) {
      toast.error(DEVICE_MESSAGES.notSupported);
      return;
    }
    setStep({ kind: "add" });
  }

  if (step.kind !== "idle") {
    return (
      <DeviceForm
        device={step.kind === "remove" ? step.device : null}
        onDone={() => {
          backToIdle();
          router.refresh();
        }}
        onCancel={backToIdle}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {devices.length > 0 && (
        <DeviceList
          devices={devices}
          canRemove={isEmailVerified}
          onRemove={(device) => setStep({ kind: "remove", device })}
        />
      )}
      {isEmailVerified ? (
        <>
          <p className="text-base">
            Entrá con tu huella, tu rostro o el PIN de este dispositivo, sin
            escribir la contraseña ni el código del segundo factor. Agregalo
            solo si es tuyo: quien pueda desbloquearlo podría entrar con tu
            cuenta.
          </p>
          <Button
            type="button"
            onClick={startAdding}
            className={`${DIALOG_BUTTON_CLASS_NAME} self-start`}
          >
            Agregar este dispositivo
          </Button>
        </>
      ) : (
        <p className="text-base text-muted-foreground">
          Primero verificá tu correo para poder agregar o quitar dispositivos.
        </p>
      )}
    </div>
  );
}
