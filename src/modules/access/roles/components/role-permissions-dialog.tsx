"use client";

import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useId, useState, useTransition } from "react";

import {
  FIELD_CONTROL_CLASS_NAME,
  DIALOG_BUTTON_CLASS_NAME,
  SELECT_ITEM_CLASS_NAME,
  SELECT_TRIGGER_CLASS_NAME,
} from "@/components/shared/form-styles";
import {
  NEUTRAL_SIDEBAR_ITEM_CLASS_NAME,
  SECTION_ICON_CLASS_NAMES,
  SECTION_SIDEBAR_ITEM_CLASS_NAMES,
} from "@/components/shared/navigation";
import { runAction } from "@/components/shared/run-action";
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
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

import type { Permission } from "../../permissions";
import { assignRolePermissionsAction } from "../actions";
import {
  listModulePermissions,
  PERMISSION_MODULES,
  type PermissionModule,
  type PermissionModuleSection,
} from "../permission-modules";
import { searchPermissionModules } from "../permission-search";
import type { RoleListItem } from "../service";

const LOCK_REASONS = {
  superUser: "El Super user siempre tiene todos los permisos.",
  ownRole: "No podés cambiar los permisos de tu propio rol.",
  notAllowed: "Podés ver estos permisos, pero no cambiarlos.",
} as const;

const SEARCH_LABEL = "Buscar permisos";
const WHOLE_MODULE_LABEL = "Todo el módulo";

function describeLock(
  role: RoleListItem,
  ownRoleId: string | null,
  canAssignPermissions: boolean,
): string | null {
  if (role.isSuperUserRole) {
    return LOCK_REASONS.superUser;
  }
  if (role.id === ownRoleId) {
    return LOCK_REASONS.ownRole;
  }
  if (!canAssignPermissions) {
    return LOCK_REASONS.notAllowed;
  }
  return null;
}

function moduleIconClassName(module: PermissionModule): string {
  return module.color ? SECTION_ICON_CLASS_NAMES[module.color] : "";
}

function findModule(moduleKey: string): PermissionModule {
  return (
    PERMISSION_MODULES.find((module) => module.key === moduleKey) ??
    PERMISSION_MODULES[0]
  );
}

function describeSelectedCount(
  permissions: readonly Permission[],
  selected: ReadonlySet<Permission>,
): string {
  const selectedCount = permissions.filter((permission) =>
    selected.has(permission),
  ).length;
  return `${selectedCount} de ${permissions.length}`;
}

type PermissionToggles = {
  idPrefix: string;
  selected: ReadonlySet<Permission>;
  canToggle: (permission: Permission) => boolean;
  setPermissions: (permissions: Permission[], isChecked: boolean) => void;
};

function PermissionSectionFields({
  section,
  toggles,
}: {
  section: PermissionModuleSection;
  toggles: PermissionToggles;
}) {
  return (
    <FieldSet className="gap-3">
      {section.title ? (
        <FieldLegend variant="label" className="text-base font-semibold">
          {section.title}
        </FieldLegend>
      ) : null}
      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {section.permissions.map((permission) => {
          const checkboxId = `${toggles.idPrefix}-${permission.key}`;
          const isToggleable = toggles.canToggle(permission.key);
          return (
            <Field
              key={permission.key}
              orientation="horizontal"
              data-disabled={isToggleable ? undefined : true}
            >
              <Checkbox
                id={checkboxId}
                checked={toggles.selected.has(permission.key)}
                disabled={!isToggleable}
                onCheckedChange={(isChecked) =>
                  toggles.setPermissions([permission.key], isChecked === true)
                }
              />
              <FieldLabel
                htmlFor={checkboxId}
                className="text-base font-normal"
              >
                {permission.label}
              </FieldLabel>
            </Field>
          );
        })}
      </div>
    </FieldSet>
  );
}

function ModuleHeading({
  module,
  selected,
}: {
  module: PermissionModule;
  selected: ReadonlySet<Permission>;
}) {
  return (
    <div className="flex items-center gap-3">
      <HugeiconsIcon
        icon={module.icon}
        className={cn("size-6 shrink-0", moduleIconClassName(module))}
        aria-hidden="true"
      />
      <h3 className={cn("text-lg font-semibold", moduleIconClassName(module))}>
        {module.label}
      </h3>
      <span className="ml-auto text-sm text-muted-foreground tabular-nums">
        {describeSelectedCount(listModulePermissions(module), selected)}
      </span>
    </div>
  );
}

function ModulePanel({
  module,
  toggles,
}: {
  module: PermissionModule;
  toggles: PermissionToggles;
}) {
  const modulePermissions = listModulePermissions(module);
  const selectedCount = modulePermissions.filter((permission) =>
    toggles.selected.has(permission),
  ).length;
  const moduleState =
    selectedCount === modulePermissions.length
      ? true
      : selectedCount > 0
        ? "indeterminate"
        : false;
  const wholeModuleId = `${toggles.idPrefix}-module-${module.key}`;

  return (
    <div
      data-section-scope={module.color ?? undefined}
      className="flex flex-col gap-6"
    >
      <ModuleHeading module={module} selected={toggles.selected} />
      <Field orientation="horizontal" className="rounded-lg bg-muted/60 p-3">
        <Checkbox
          id={wholeModuleId}
          aria-label={`${WHOLE_MODULE_LABEL} ${module.label}`}
          checked={moduleState}
          disabled={!modulePermissions.some(toggles.canToggle)}
          onCheckedChange={(isChecked) =>
            toggles.setPermissions(modulePermissions, isChecked === true)
          }
        />
        <FieldLabel
          htmlFor={wholeModuleId}
          className="text-base font-semibold"
        >
          {WHOLE_MODULE_LABEL}
        </FieldLabel>
      </Field>
      {module.sections.map((section) => (
        <PermissionSectionFields
          key={section.key}
          section={section}
          toggles={toggles}
        />
      ))}
    </div>
  );
}

function SearchResults({
  query,
  toggles,
}: {
  query: string;
  toggles: PermissionToggles;
}) {
  const results = searchPermissionModules(PERMISSION_MODULES, query);
  if (results.length === 0) {
    return (
      <p className="text-base text-muted-foreground">
        Ningún permiso coincide con “{query.trim()}”.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      {results.map((module) => (
        <section
          key={module.key}
          data-section-scope={module.color ?? undefined}
          className="flex flex-col gap-4"
        >
          <ModuleHeading
            module={findModule(module.key)}
            selected={toggles.selected}
          />
          {module.sections.map((section) => (
            <PermissionSectionFields
              key={section.key}
              section={section}
              toggles={toggles}
            />
          ))}
        </section>
      ))}
    </div>
  );
}

function ModuleNavigation({
  activeModuleKey,
  selected,
  onModuleChange,
}: {
  activeModuleKey: string | null;
  selected: ReadonlySet<Permission>;
  onModuleChange: (moduleKey: string) => void;
}) {
  return (
    <nav
      aria-label="Módulos"
      className="hidden w-60 shrink-0 flex-col gap-1 overflow-y-auto border-r p-3 md:flex"
    >
      {PERMISSION_MODULES.map((module) => {
        const isActive = module.key === activeModuleKey;
        return (
          <Button
            key={module.key}
            type="button"
            variant="ghost"
            data-active={isActive || undefined}
            aria-current={isActive ? "true" : undefined}
            onClick={() => onModuleChange(module.key)}
            className={cn(
              "h-10 justify-start gap-3 px-3 text-base data-active:font-semibold",
              module.color
                ? SECTION_SIDEBAR_ITEM_CLASS_NAMES[module.color]
                : NEUTRAL_SIDEBAR_ITEM_CLASS_NAME,
            )}
          >
            <HugeiconsIcon
              icon={module.icon}
              data-icon="inline-start"
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 truncate text-left">
              {module.label}
            </span>
            <span className="text-sm font-normal text-muted-foreground tabular-nums">
              {describeSelectedCount(listModulePermissions(module), selected)}
            </span>
          </Button>
        );
      })}
    </nav>
  );
}

function ModuleSelect({
  id,
  activeModuleKey,
  onModuleChange,
}: {
  id: string;
  activeModuleKey: string;
  onModuleChange: (moduleKey: string) => void;
}) {
  return (
    <Field className="border-b p-4 md:hidden">
      <FieldLabel htmlFor={id} className="text-base">
        Módulo
      </FieldLabel>
      <Select value={activeModuleKey} onValueChange={onModuleChange}>
        <SelectTrigger
          id={id}
          className={cn("w-full", SELECT_TRIGGER_CLASS_NAME)}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PERMISSION_MODULES.map((module) => (
            <SelectItem
              key={module.key}
              value={module.key}
              className={SELECT_ITEM_CLASS_NAME}
            >
              {module.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function PermissionSearchField({
  query,
  onQueryChange,
}: {
  query: string;
  onQueryChange: (query: string) => void;
}) {
  return (
    <div role="search" className="relative">
      <Input
        type="search"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        aria-label={SEARCH_LABEL}
        placeholder={SEARCH_LABEL}
        className={cn(
          FIELD_CONTROL_CLASS_NAME,
          "pr-10 [&::-webkit-search-cancel-button]:appearance-none",
        )}
      />
      {query && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onQueryChange("")}
          aria-label="Borrar la búsqueda"
          className="absolute top-1/2 right-1 size-8 -translate-y-1/2 text-muted-foreground"
        >
          <HugeiconsIcon icon={Cancel01Icon} aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

export function RolePermissionsDialog({
  role,
  ownRoleId,
  heldPermissions,
  canAssignPermissions,
  onClose,
}: {
  role: RoleListItem;
  ownRoleId: string | null;
  heldPermissions: Permission[];
  canAssignPermissions: boolean;
  onClose: () => void;
}) {
  const idPrefix = useId();
  const [selected, setSelected] = useState<ReadonlySet<Permission>>(
    () => new Set(role.permissions),
  );
  const [activeModuleKey, setActiveModuleKey] = useState(
    PERMISSION_MODULES[0].key,
  );
  const [query, setQuery] = useState("");
  const [isSaving, startSaving] = useTransition();
  const lockReason = describeLock(role, ownRoleId, canAssignPermissions);
  const isLocked = lockReason !== null;
  const held = new Set(heldPermissions);
  const original = new Set(role.permissions);
  const isSearching = query.trim() !== "";

  function canToggle(permission: Permission): boolean {
    return !isLocked && (held.has(permission) || original.has(permission));
  }

  function setPermissions(permissions: Permission[], isChecked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      for (const permission of permissions.filter(canToggle)) {
        if (isChecked) {
          next.add(permission);
        } else {
          next.delete(permission);
        }
      }
      return next;
    });
  }

  function showModule(moduleKey: string) {
    setQuery("");
    setActiveModuleKey(moduleKey);
  }

  const hasUngrantablePermissions =
    !isLocked &&
    PERMISSION_MODULES.some((module) =>
      listModulePermissions(module).some(
        (permission) => !canToggle(permission),
      ),
    );

  const toggles: PermissionToggles = {
    idPrefix: `${idPrefix}-permission`,
    selected,
    canToggle,
    setPermissions,
  };

  function save() {
    startSaving(async () => {
      const result = await runAction(
        () => assignRolePermissionsAction(role.id, [...selected]),
        "Permisos guardados.",
      );
      if (result?.status === "success") {
        onClose();
      }
    });
  }

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="h-[min(85dvh,56rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-5xl max-sm:h-dvh max-sm:max-w-full max-sm:rounded-none">
        <DialogHeader className="gap-3 pr-8">
          <DialogTitle className="text-lg">Permisos de {role.name}</DialogTitle>
          <DialogDescription className="text-base">
            {lockReason ?? "Marcá acciones sueltas o el módulo completo."}
          </DialogDescription>
          <PermissionSearchField query={query} onQueryChange={setQuery} />
        </DialogHeader>
        <div className="-mx-4 flex min-h-0 flex-col border-t md:flex-row">
          <ModuleNavigation
            activeModuleKey={isSearching ? null : activeModuleKey}
            selected={selected}
            onModuleChange={showModule}
          />
          <ModuleSelect
            id={`${idPrefix}-module`}
            activeModuleKey={activeModuleKey}
            onModuleChange={showModule}
          />
          <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
            {isSearching ? (
              <SearchResults query={query} toggles={toggles} />
            ) : (
              <ModulePanel
                module={findModule(activeModuleKey)}
                toggles={toggles}
              />
            )}
          </div>
        </div>
        <DialogFooter className="items-center">
          {hasUngrantablePermissions && (
            <FieldDescription className="sm:mr-auto">
              Los permisos que no tenés aparecen deshabilitados: solo podés
              otorgar los tuyos.
            </FieldDescription>
          )}
          <DialogClose asChild>
            <Button variant="outline" className={DIALOG_BUTTON_CLASS_NAME}>
              {isLocked ? "Cerrar" : "Cancelar"}
            </Button>
          </DialogClose>
          {!isLocked && (
            <Button
              onClick={save}
              disabled={isSaving}
              className={DIALOG_BUTTON_CLASS_NAME}
            >
              {isSaving ? "Guardando…" : "Guardar permisos"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
