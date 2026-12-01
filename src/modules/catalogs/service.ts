import { hasPermission, type UserAccess } from "@/modules/access";
import {
  type DatabaseTransaction,
  runInTransactionAs,
} from "@/platform/database/client";
import { isUniqueViolation } from "@/platform/database/errors";
import {
  type Comparator,
  compareText,
  type ListPage,
  paginateList,
} from "@/platform/list-query";
import {
  type ActionResult,
  type FailedActionResult,
  type OperationResult,
  reject,
  SUCCESS,
} from "@/platform/operation-result";

import {
  CATALOG_ENTRIES,
  type CatalogEntry,
  type CatalogGroup,
  catalogPermission,
  type CatalogKey,
  findCatalogByKey,
  HEALTHCARE_PROFESSIONALS_CATALOG,
  HEALTHCARE_PROFESSIONALS_PICKER,
  type PickerCatalog,
} from "./definitions";
import { countActiveHealthcareProfessionals } from "./professionals/service";
import {
  type CatalogOptionRecord,
  type CatalogOrderEntry,
  countActiveOptionsByCatalog,
  findCatalogOptionsByIds,
  findOptionIdBySystemKey,
  insertOrReactivateOption,
  listCatalogOptions,
  listSelectableOptionRecords,
  lockCatalogOrder,
  saveCatalogOrder,
  setOptionActive,
  updateOptionDetails,
} from "./repository";
import {
  type CatalogFieldData,
  checkCatalogSelection,
  isCatalogEntryId,
  type SelectableCatalogEntry,
} from "./selection";
import type {
  CatalogOptionDetails,
  CatalogOptionListQuery,
  CatalogOptionMove,
  CatalogOptionSortKey,
  CatalogOptionState,
} from "./schemas";

export type CatalogOptionListItem = CatalogOptionRecord & {
  position: number;
};

const CATALOG_OPTION_COMPARATORS: Record<
  CatalogOptionSortKey,
  Comparator<CatalogOptionListItem>
> = {
  sortOrder: (first, second) => first.position - second.position,
  label: (first, second) => compareText(first.label, second.label),
};

export function listVisibleCatalogs(access: UserAccess): CatalogEntry[] {
  return CATALOG_ENTRIES.filter((definition) =>
    hasPermission(access, catalogPermission(definition, "view")),
  );
}

export function resolveVisibleCatalog(
  access: UserAccess,
  requestedSlug: string | undefined,
): CatalogEntry | null {
  const visibleCatalogs = listVisibleCatalogs(access);
  if (requestedSlug === undefined) {
    return visibleCatalogs[0] ?? null;
  }
  const requestedCatalog = CATALOG_ENTRIES.find(
    (definition) => definition.slug === requestedSlug,
  );
  if (!requestedCatalog) {
    return visibleCatalogs[0] ?? null;
  }
  return visibleCatalogs.includes(requestedCatalog) ? requestedCatalog : null;
}

function matchesState(
  option: CatalogOptionRecord,
  state: CatalogOptionState,
): boolean {
  if (state === "all") {
    return true;
  }
  return option.isActive === (state === "active");
}

export async function searchCatalogOptions(
  catalog: CatalogKey,
  { state, ...query }: CatalogOptionListQuery,
): Promise<ListPage<CatalogOptionListItem>> {
  const options = (await listCatalogOptions(catalog))
    .map((option, index) => ({ ...option, position: index + 1 }))
    .filter((option) => matchesState(option, state));
  return paginateList(
    options,
    query,
    (option) => `${option.label} ${option.description ?? ""}`,
    CATALOG_OPTION_COMPARATORS,
  );
}

export const CATALOG_REJECTION_MESSAGES = {
  optionMissing: "La opción ya no existe. Actualizá la pantalla.",
  alreadyFirst: "La opción ya está en el primer lugar.",
  alreadyLast: "La opción ya está en el último lugar.",
  invalidMoveTarget:
    "Esa opción ya no se puede mover a ese lugar. Actualizá la pantalla.",
} as const;

function rejectDuplicateLabel(label: string): FailedActionResult {
  return {
    status: "invalid",
    fieldErrors: { label: [`Ya existe «${label}» en este catálogo.`] },
  };
}

export type CreateCatalogOptionResult =
  | FailedActionResult
  | { status: "success"; wasReactivated: boolean; optionId: string };

export async function createCatalogOption(
  actorUserId: string,
  catalog: CatalogKey,
  details: CatalogOptionDetails,
): Promise<CreateCatalogOptionResult> {
  const outcome = await runInTransactionAs(actorUserId, (transaction) =>
    insertOrReactivateOption(transaction, catalog, details, actorUserId),
  );
  if (outcome.kind === "duplicate") {
    return rejectDuplicateLabel(details.label);
  }
  return {
    status: "success",
    wasReactivated: outcome.kind === "reactivated",
    optionId: outcome.optionId,
  };
}

export function listSelectableCatalogOptions(
  catalog: CatalogKey,
  savedOptionIds: readonly string[] = [],
): Promise<SelectableCatalogEntry[]> {
  return listSelectableOptionRecords(
    catalog,
    savedOptionIds.filter(isCatalogEntryId),
  );
}

// La siembra de drizzle/0017 marca así la opción "Otra" de Religión, que exige detalle.
const RELIGION_OTHER_SYSTEM_KEY = "religion_other";

export function findReligionOtherOptionId(): Promise<string | null> {
  return findOptionIdBySystemKey("religion", RELIGION_OTHER_SYSTEM_KEY);
}

// La siembra de drizzle/0024 marca así "Lesión neurológica", que exige detalle aunque cambie su etiqueta.
const NEUROLOGICAL_LESION_SYSTEM_KEY = "ambulation_cause_neurological_lesion";

export function findNeurologicalLesionCauseOptionId(): Promise<string | null> {
  return findOptionIdBySystemKey(
    "ambulation_cause",
    NEUROLOGICAL_LESION_SYSTEM_KEY,
  );
}

// La siembra de drizzle/0030 marca así el motivo de sedación "Otro", que exige detalle aunque cambie su etiqueta.
const SEDATION_REASON_OTHER_SYSTEM_KEY = "epicrisis_sedation_reason_other";

export function findSedationReasonOtherOptionId(): Promise<string | null> {
  return findOptionIdBySystemKey(
    "epicrisis_sedation_reason",
    SEDATION_REASON_OTHER_SYSTEM_KEY,
  );
}

export async function validateCatalogSelection(
  transaction: DatabaseTransaction,
  catalog: CatalogKey,
  selectedOptionIds: readonly string[],
  savedOptionIds: readonly string[],
): Promise<OperationResult> {
  if (!selectedOptionIds.every(isCatalogEntryId)) {
    return reject(CATALOG_REJECTION_MESSAGES.optionMissing);
  }
  const foundOptions =
    selectedOptionIds.length === 0
      ? []
      : await findCatalogOptionsByIds(transaction, catalog, selectedOptionIds);
  return checkCatalogSelection(
    selectedOptionIds,
    savedOptionIds,
    foundOptions,
    CATALOG_REJECTION_MESSAGES.optionMissing,
  );
}

export function canCreateCatalogEntries(
  access: UserAccess,
  catalog: PickerCatalog,
): boolean {
  const scope =
    catalog === HEALTHCARE_PROFESSIONALS_PICKER
      ? HEALTHCARE_PROFESSIONALS_CATALOG
      : findCatalogByKey(catalog);
  return hasPermission(access, catalogPermission(scope, "create"));
}

export async function loadCatalogField(
  access: UserAccess,
  catalog: CatalogKey,
  savedIds: readonly string[],
): Promise<CatalogFieldData> {
  return {
    catalog,
    options: await listSelectableCatalogOptions(catalog, savedIds),
    canCreate: canCreateCatalogEntries(access, catalog),
  };
}

export async function updateCatalogOption(
  actorUserId: string,
  optionId: string,
  details: CatalogOptionDetails,
): Promise<ActionResult> {
  try {
    const wasUpdated = await runInTransactionAs(actorUserId, (transaction) =>
      updateOptionDetails(transaction, optionId, details, actorUserId),
    );
    return wasUpdated
      ? SUCCESS
      : reject(CATALOG_REJECTION_MESSAGES.optionMissing);
  } catch (error) {
    if (isUniqueViolation(error)) {
      return rejectDuplicateLabel(details.label);
    }
    throw error;
  }
}

export async function setCatalogOptionActive(
  actorUserId: string,
  optionId: string,
  isActive: boolean,
): Promise<OperationResult> {
  const optionExists = await runInTransactionAs(actorUserId, (transaction) =>
    setOptionActive(transaction, optionId, isActive, actorUserId),
  );
  return optionExists
    ? SUCCESS
    : reject(CATALOG_REJECTION_MESSAGES.optionMissing);
}

function resolveMoveTarget(
  activeIds: string[],
  optionId: string,
  move: CatalogOptionMove,
): string | OperationResult {
  if ("targetOptionId" in move) {
    return activeIds.includes(move.targetOptionId)
      ? move.targetOptionId
      : reject(CATALOG_REJECTION_MESSAGES.invalidMoveTarget);
  }
  const optionIndex = activeIds.indexOf(optionId);
  if (move.direction === "up") {
    return (
      activeIds[optionIndex - 1] ??
      reject(CATALOG_REJECTION_MESSAGES.alreadyFirst)
    );
  }
  return (
    activeIds[optionIndex + 1] ?? reject(CATALOG_REJECTION_MESSAGES.alreadyLast)
  );
}

function placeOptionAtTarget(
  entries: CatalogOrderEntry[],
  optionId: string,
  targetId: string,
): CatalogOrderEntry[] {
  const optionIndex = entries.findIndex((entry) => entry.id === optionId);
  const targetIndex = entries.findIndex((entry) => entry.id === targetId);
  const option = entries[optionIndex];
  if (!option || optionIndex === targetIndex) {
    return entries;
  }
  const remaining = entries.filter((entry) => entry.id !== optionId);
  const targetIndexInRemaining = remaining.findIndex(
    (entry) => entry.id === targetId,
  );
  const isMovingDown = optionIndex < targetIndex;
  const insertionIndex = isMovingDown
    ? targetIndexInRemaining + 1
    : targetIndexInRemaining;
  return remaining.toSpliced(insertionIndex, 0, option);
}

export async function moveCatalogOption(
  actorUserId: string,
  catalog: CatalogKey,
  optionId: string,
  move: CatalogOptionMove,
): Promise<OperationResult> {
  const definition = findCatalogByKey(catalog);
  if (!definition.isReorderable) {
    return reject(
      `${definition.label} tiene un orden fijo: las opciones nuevas van al final.`,
    );
  }
  return runInTransactionAs(actorUserId, async (transaction) => {
    const entries = await lockCatalogOrder(transaction, catalog);
    const activeIds = entries
      .filter((entry) => entry.isActive)
      .map((entry) => entry.id);
    if (!activeIds.includes(optionId)) {
      return reject(CATALOG_REJECTION_MESSAGES.invalidMoveTarget);
    }
    const target = resolveMoveTarget(activeIds, optionId, move);
    if (typeof target !== "string") {
      return target;
    }
    await saveCatalogOrder(
      transaction,
      placeOptionAtTarget(entries, optionId, target),
      actorUserId,
    );
    return SUCCESS;
  });
}

export type ActiveCatalogEntryCount = {
  slug: string;
  label: string;
  group: CatalogGroup;
  activeCount: number;
};

export async function countActiveCatalogEntries(): Promise<
  ActiveCatalogEntryCount[]
> {
  const [optionCounts, activeProfessionalCount] = await Promise.all([
    countActiveOptionsByCatalog(),
    countActiveHealthcareProfessionals(),
  ]);
  const activeCountByCatalog = new Map(
    optionCounts.map(({ catalog, activeCount }) => [catalog, activeCount]),
  );
  return CATALOG_ENTRIES.map((entry) => ({
    slug: entry.slug,
    label: entry.label,
    group: entry.group,
    activeCount:
      entry.kind === "healthcareProfessionals"
        ? activeProfessionalCount
        : (activeCountByCatalog.get(entry.key) ?? 0),
  }));
}
