"use client";

import { FilterHorizontalIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useId } from "react";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { Badge } from "@/components/ui/badge";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { LIST_PARAMETERS } from "@/platform/list-query";

import { FilterSelect, type TableFilter } from "./filter-select";
import { useListHref } from "./list-controls";

export type ColumnVisibilityOption = {
  id: string;
  label: string;
  isVisible: boolean;
  changeVisibility: (isVisible: boolean) => void;
};

const FILTERS_LABEL = "Filtros";
const LABEL_CLASS_NAME = "text-base";

function describeFiltersButton(activeCount: number): string {
  if (activeCount === 0) {
    return FILTERS_LABEL;
  }
  return activeCount === 1
    ? `${FILTERS_LABEL}, 1 activo`
    : `${FILTERS_LABEL}, ${activeCount} activos`;
}

// RF-TAB-01: los filtros y las columnas visibles van siempre en una ventana.
export function DataTableFiltersDialog({
  filters,
  columns,
}: {
  filters: TableFilter[];
  columns: ColumnVisibilityOption[];
}) {
  const router = useRouter();
  const buildHref = useListHref();
  const idPrefix = useId();
  const activeCount = filters.filter(({ value }) => value !== null).length;
  const title = columns.length > 0 ? "Filtros y columnas" : FILTERS_LABEL;

  function clearFilters() {
    router.push(
      buildHref({
        ...Object.fromEntries(
          filters.map(({ parameter }) => [parameter, null]),
        ),
        [LIST_PARAMETERS.page]: null,
      }),
    );
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={describeFiltersButton(activeCount)}
          className={DIALOG_BUTTON_CLASS_NAME}
        >
          <HugeiconsIcon
            icon={FilterHorizontalIcon}
            data-icon="inline-start"
            aria-hidden="true"
          />
          {FILTERS_LABEL}
          {activeCount > 0 && (
            <Badge aria-hidden="true" className="tabular-nums">
              {activeCount}
            </Badge>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg">{title}</DialogTitle>
          <DialogDescription className="text-base">
            La lista se actualiza apenas elegís una opción.
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          {filters.map((filter) => {
            const filterId = `${idPrefix}-${filter.parameter}`;
            return (
              <Field key={filter.parameter}>
                <FieldLabel htmlFor={filterId} className={LABEL_CLASS_NAME}>
                  {filter.label}
                </FieldLabel>
                <FilterSelect filter={filter} id={filterId} />
              </Field>
            );
          })}
          {columns.length > 0 && (
            <FieldSet>
              <FieldLegend variant="label" className={LABEL_CLASS_NAME}>
                Columnas visibles
              </FieldLegend>
              <FieldGroup className="gap-3">
                {columns.map((column) => {
                  const columnId = `${idPrefix}-column-${column.id}`;
                  return (
                    <Field key={column.id} orientation="horizontal">
                      <Checkbox
                        id={columnId}
                        checked={column.isVisible}
                        onCheckedChange={(isChecked) =>
                          column.changeVisibility(isChecked === true)
                        }
                      />
                      <FieldLabel
                        htmlFor={columnId}
                        className={`${LABEL_CLASS_NAME} font-normal`}
                      >
                        {column.label}
                      </FieldLabel>
                    </Field>
                  );
                })}
              </FieldGroup>
            </FieldSet>
          )}
        </FieldGroup>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className={DIALOG_BUTTON_CLASS_NAME}
            disabled={activeCount === 0}
            onClick={clearFilters}
          >
            Quitar filtros
          </Button>
          <DialogClose asChild>
            <Button type="button" className={DIALOG_BUTTON_CLASS_NAME}>
              Listo
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
