"use client";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";

export type ChecklistItem = {
  id: string;
  label: string;
  description: string | null;
};

function toggleId(
  selectedIds: ReadonlySet<string>,
  id: string,
  isChecked: boolean,
): ReadonlySet<string> {
  const next = new Set(selectedIds);
  if (isChecked) {
    next.add(id);
  } else {
    next.delete(id);
  }
  return next;
}

export function ChecklistField({
  id,
  legend,
  items,
  selectedIds,
  onSelectedIdsChange,
  selectAllLabel,
  selectNoneLabel,
}: {
  id: string;
  legend: string;
  items: readonly ChecklistItem[];
  selectedIds: ReadonlySet<string>;
  onSelectedIdsChange: (selectedIds: ReadonlySet<string>) => void;
  selectAllLabel: string;
  selectNoneLabel: string;
}) {
  return (
    <FieldSet className="gap-3">
      <FieldLegend className="sr-only">{legend}</FieldLegend>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className={DIALOG_BUTTON_CLASS_NAME}
          disabled={selectedIds.size === items.length}
          onClick={() =>
            onSelectedIdsChange(new Set(items.map((item) => item.id)))
          }
        >
          {selectAllLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          className={DIALOG_BUTTON_CLASS_NAME}
          disabled={selectedIds.size === 0}
          onClick={() => onSelectedIdsChange(new Set())}
        >
          {selectNoneLabel}
        </Button>
      </div>
      <FieldGroup className="gap-3">
        {items.map((item) => {
          const checkboxId = `${id}-${item.id}`;
          return (
            <Field key={item.id} orientation="horizontal">
              <Checkbox
                id={checkboxId}
                checked={selectedIds.has(item.id)}
                onCheckedChange={(isChecked) =>
                  onSelectedIdsChange(
                    toggleId(selectedIds, item.id, isChecked === true),
                  )
                }
              />
              <FieldContent>
                <FieldLabel
                  htmlFor={checkboxId}
                  className="text-base font-normal"
                >
                  {item.label}
                </FieldLabel>
                {item.description && (
                  <FieldDescription>{item.description}</FieldDescription>
                )}
              </FieldContent>
            </Field>
          );
        })}
      </FieldGroup>
    </FieldSet>
  );
}
