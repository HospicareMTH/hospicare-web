"use client";

import { ViewIcon, ViewOffSlashIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import { type ComponentProps, useState } from "react";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";

// Edge agrega su propio botón para ver la contraseña.
const HIDE_BROWSER_REVEAL_CLASS_NAME = "[&::-ms-reveal]:hidden";

export function PasswordInput({
  className,
  inputClassName,
  ...inputProps
}: Omit<ComponentProps<typeof InputGroupInput>, "type"> & {
  inputClassName?: string;
}) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <InputGroup className={cn("h-10", className)}>
      <InputGroupInput
        {...inputProps}
        type={isVisible ? "text" : "password"}
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
        className={cn(
          "h-full text-base md:text-base",
          HIDE_BROWSER_REVEAL_CLASS_NAME,
          inputClassName,
        )}
      />
      <InputGroupAddon align="inline-end" className="py-0">
        <InputGroupButton
          size="icon-sm"
          aria-label={isVisible ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-controls={inputProps.id}
          onClick={() => setIsVisible(!isVisible)}
          className="size-9"
        >
          <HugeiconsIcon
            icon={isVisible ? ViewOffSlashIcon : ViewIcon}
            className="size-5"
            aria-hidden="true"
          />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}
