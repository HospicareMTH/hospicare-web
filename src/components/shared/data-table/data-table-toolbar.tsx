"use client";

import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Form from "next/form";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useState } from "react";

import {
  DIALOG_BUTTON_CLASS_NAME,
  FIELD_CONTROL_CLASS_NAME,
} from "@/components/shared/form-styles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LIST_PARAMETERS } from "@/platform/list-query";

import { useListHref } from "./list-controls";

const SEARCH_BUTTON_LABEL = "Buscar";

function SearchForm({
  search,
  searchLabel,
}: {
  search: string;
  searchLabel: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const buildHref = useListHref();
  const [value, setValue] = useState(search);
  const preservedParams = [...searchParams.entries()].filter(
    ([name]) =>
      name !== LIST_PARAMETERS.search && name !== LIST_PARAMETERS.page,
  );

  function clearSearch() {
    setValue("");
    if (search) {
      router.push(
        buildHref({
          [LIST_PARAMETERS.search]: null,
          [LIST_PARAMETERS.page]: null,
        }),
      );
    }
  }

  return (
    <Form
      action={pathname}
      role="search"
      className="flex w-full items-center gap-2 lg:w-auto"
    >
      {preservedParams.map(([name, parameterValue]) => (
        <input key={name} type="hidden" name={name} value={parameterValue} />
      ))}
      <div className="relative min-w-0 flex-1 lg:w-64 lg:flex-none">
        <Input
          type="search"
          name={LIST_PARAMETERS.search}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-label={searchLabel}
          placeholder={searchLabel}
          className={`${FIELD_CONTROL_CLASS_NAME} pr-10 [&::-webkit-search-cancel-button]:appearance-none`}
        />
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={clearSearch}
            aria-label="Borrar la búsqueda"
            className="absolute top-1/2 right-1 size-8 -translate-y-1/2 text-muted-foreground"
          >
            <HugeiconsIcon icon={Cancel01Icon} aria-hidden="true" />
          </Button>
        )}
      </div>
      <Button
        type="submit"
        variant="outline"
        aria-label={SEARCH_BUTTON_LABEL}
        className={`${DIALOG_BUTTON_CLASS_NAME} max-sm:w-10 max-sm:px-0`}
      >
        <HugeiconsIcon
          icon={Search01Icon}
          data-icon="inline-start"
          aria-hidden="true"
        />
        <span className="max-sm:hidden">{SEARCH_BUTTON_LABEL}</span>
      </Button>
    </Form>
  );
}

export function DataTableToolbar({
  search,
  searchLabel,
  listOptions,
  action,
}: {
  search: string;
  searchLabel: string;
  listOptions: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <SearchForm key={search} search={search} searchLabel={searchLabel} />
      <div className="flex flex-wrap items-center gap-2">
        {listOptions}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {action}
        </div>
      </div>
    </div>
  );
}
