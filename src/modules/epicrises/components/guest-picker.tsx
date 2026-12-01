"use client";

import { UnfoldMoreIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { FieldFrame } from "@/components/shared/form-fields";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { formatDni } from "@/platform/dni";
import { normalizeForSearch } from "@/platform/list-query";

import { buildNewEpicrisisPath } from "../schemas";

export type GuestPickerOption = {
  id: string;
  fullName: string;
  dni: string;
  clinicalRecordNumber: number;
};

const PICKER_ID = "epicrisis-guest";

function describeGuest(guest: GuestPickerOption): string {
  return `N.° ${guest.clinicalRecordNumber} · DNI ${formatDni(guest.dni)}`;
}

function searchableText(guest: GuestPickerOption): string {
  return normalizeForSearch(
    `${guest.fullName} ${guest.dni} ${formatDni(guest.dni)} ${guest.clinicalRecordNumber}`,
  );
}

// RF-EPI-02: se elige entre los huéspedes vigentes sin epicrisis activa.
export function GuestPicker({ guests }: { guests: GuestPickerOption[] }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const normalizedSearch = normalizeForSearch(search.trim());
  const matchingGuests = guests.filter((guest) =>
    searchableText(guest).includes(normalizedSearch),
  );

  return (
    <FieldFrame
      id={PICKER_ID}
      label="Huésped"
      isRequired
      errors={undefined}
      className="max-w-xl"
    >
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            id={PICKER_ID}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={isOpen}
            className="h-auto min-h-10 w-full justify-between px-3 py-2 text-left text-base font-normal text-muted-foreground"
          >
            Elegí a quién le vas a emitir la epicrisis
            <HugeiconsIcon
              icon={UnfoldMoreIcon}
              className="size-4 shrink-0 opacity-50"
              aria-hidden="true"
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-(--radix-popover-trigger-width) min-w-64 p-0"
        >
          <Command shouldFilter={false}>
            <CommandInput
              value={search}
              onValueChange={setSearch}
              placeholder="Nombre, DNI o número de historia clínica"
              className="text-base"
            />
            <CommandList>
              {matchingGuests.length === 0 && (
                <CommandEmpty>
                  Ningún huésped sin epicrisis coincide con la búsqueda.
                </CommandEmpty>
              )}
              {matchingGuests.length > 0 && (
                <CommandGroup>
                  {matchingGuests.map((guest) => (
                    <CommandItem
                      key={guest.id}
                      value={guest.id}
                      onSelect={() => {
                        setIsOpen(false);
                        router.push(buildNewEpicrisisPath(guest.id));
                      }}
                      className="min-h-10 text-base"
                    >
                      <span className="flex flex-col">
                        <span>{guest.fullName}</span>
                        <span className="text-sm text-muted-foreground tabular-nums">
                          {describeGuest(guest)}
                        </span>
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </FieldFrame>
  );
}
