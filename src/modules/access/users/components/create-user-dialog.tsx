"use client";

import { type FormEvent, useState, useTransition } from "react";

import { PasswordInput } from "@/components/shared/password-input";
import { RequiredFieldLabel } from "@/components/shared/required-field-label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { runAction } from "@/components/shared/run-action";
import {
  DIALOG_BUTTON_CLASS_NAME,
  FIELD_CONTROL_CLASS_NAME,
} from "@/components/shared/form-styles";

import { createUserAction } from "../actions";
import type { RoleOption } from "../../roles/repository";
import { PASSWORD_MIN_LENGTH } from "../../schemas";
import { RoleSelectField } from "../../roles/components/role-select-field";

type FieldErrors = Record<string, string[] | undefined>;

const FORM_ID = "create-user-form";

const TEXT_FIELDS = [
  {
    name: "name",
    label: "Nombre",
    type: "text",
    autoComplete: "off",
    hint: null,
  },
  {
    name: "email",
    label: "Correo electrónico",
    type: "email",
    autoComplete: "off",
    hint: null,
  },
  {
    name: "password",
    label: "Contraseña inicial",
    type: "password",
    autoComplete: "new-password",
    hint: `Al menos ${PASSWORD_MIN_LENGTH} caracteres.`,
  },
  {
    name: "passwordConfirmation",
    label: "Repetí la contraseña",
    type: "password",
    autoComplete: "new-password",
    hint: null,
  },
] as const;

export function CreateUserDialog({
  roles,
  onClose,
}: {
  roles: RoleOption[];
  onClose: () => void;
}) {
  const [roleId, setRoleId] = useState("");
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isCreating, startCreating] = useTransition();

  function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const input = {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      passwordConfirmation: String(formData.get("passwordConfirmation") ?? ""),
      roleId,
      isEmailVerified,
    };

    startCreating(async () => {
      const result = await runAction(
        () => createUserAction(input),
        "Usuario creado.",
      );
      if (result?.status === "invalid") {
        setFieldErrors(result.fieldErrors);
      }
      if (result?.status === "success") {
        onClose();
      }
    });
  }

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg">Crear usuario</DialogTitle>
          <DialogDescription className="text-base">
            La persona va a entrar con este correo y la contraseña que escribas
            acá. Si podés, invitala en lugar de crear el usuario: así elige su
            propia contraseña.
          </DialogDescription>
        </DialogHeader>
        <form id={FORM_ID} onSubmit={createUser} noValidate>
          <FieldGroup>
            {TEXT_FIELDS.map((field, index) => {
              const errors = fieldErrors[field.name];
              const id = `create-user-${field.name}`;
              const controlProps = {
                id,
                name: field.name,
                required: true,
                autoComplete: field.autoComplete,
                "aria-invalid": errors ? true : undefined,
                "aria-describedby": field.hint ? `${id}-hint` : undefined,
              };
              return (
                <Field
                  key={field.name}
                  data-invalid={errors ? true : undefined}
                >
                  <RequiredFieldLabel htmlFor={id} className="text-base">
                    {field.label}
                  </RequiredFieldLabel>
                  {field.type === "password" ? (
                    <PasswordInput {...controlProps} />
                  ) : (
                    <Input
                      {...controlProps}
                      type={field.type}
                      autoFocus={index === 0}
                      className={FIELD_CONTROL_CLASS_NAME}
                    />
                  )}
                  {field.hint && (
                    <p
                      id={`${id}-hint`}
                      className="text-sm text-muted-foreground"
                    >
                      {field.hint}
                    </p>
                  )}
                  <FieldError
                    errors={errors?.map((message) => ({ message }))}
                  />
                </Field>
              );
            })}
            <RoleSelectField
              id="create-user-role"
              roles={roles}
              value={roleId}
              onValueChange={setRoleId}
              errors={fieldErrors.roleId}
            />
            <Field orientation="horizontal">
              <Checkbox
                id="create-user-email-verified"
                checked={isEmailVerified}
                onCheckedChange={(checked) =>
                  setIsEmailVerified(checked === true)
                }
                aria-describedby="create-user-email-verified-hint"
              />
              <FieldContent>
                <FieldLabel
                  htmlFor="create-user-email-verified"
                  className="text-base font-normal"
                >
                  Correo verificado
                </FieldLabel>
                <FieldDescription id="create-user-email-verified-hint">
                  Marcalo solo si sabés que el correo es de esta persona. Si no,
                  va a tener que verificarlo desde Mi cuenta para poder cambiar
                  su nombre y su contraseña.
                </FieldDescription>
              </FieldContent>
            </Field>
          </FieldGroup>
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" className={DIALOG_BUTTON_CLASS_NAME}>
              Cancelar
            </Button>
          </DialogClose>
          <Button
            type="submit"
            form={FORM_ID}
            disabled={isCreating}
            className={DIALOG_BUTTON_CLASS_NAME}
          >
            {isCreating ? "Creando…" : "Crear usuario"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
