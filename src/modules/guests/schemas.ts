import { z } from "zod";

import {
  ADDRESS_LIMITS,
  dniSchema,
  HEALTH_INSURANCE_MEMBER_NUMBER_MAX_LENGTH,
  optionalOptionIdSchema,
  optionalTextSchema,
  optionIdsSchema,
  pastOrTodayDateSchema,
  PERSON_NAME_LIMITS,
  requiredTextSchema,
} from "@/platform/field-validation";
import {
  type ListQuery,
  type ListSort,
  parseListQuery,
  readSearchParam,
  type SearchParams,
} from "@/platform/list-query";
import type { RejectedOperation } from "@/platform/operation-result";

import type { GuestOrigin } from "./tables";

export const GUESTS_PATH = "/huespedes";
export const NEW_GUEST_PATH = "/huespedes/nuevo";

export function buildGuestPath(guestId: string): string {
  return `${GUESTS_PATH}/${guestId}`;
}

export function buildEditGuestPath(guestId: string): string {
  return `${buildGuestPath(guestId)}/editar`;
}

export const PRINT_FOLDER_LABEL = "Imprimir carpeta";

const FOLDER_SELECTION_PARAMETERS = {
  annulledEpicrisisIds: "epicrisis-anuladas",
  attachmentIds: "adjuntos",
} as const;

const FOLDER_SELECTION_SEPARATOR = ",";

// RF-DOC-02: null es todo lo que haya; una lista, solo lo elegido.
export type FolderSelection = {
  annulledEpicrisisIds: readonly string[] | null;
  attachmentIds: readonly string[] | null;
};

export const COMPLETE_FOLDER_SELECTION: FolderSelection = {
  annulledEpicrisisIds: null,
  attachmentIds: null,
};

export type FolderPrintOption = {
  id: string;
  label: string;
  unprintableReason: string | null;
};

export type FolderPrintOptions = {
  annulledEpicrises: FolderPrintOption[];
  attachments: FolderPrintOption[];
};

export type FolderPrintOptionsResult =
  { status: "success"; options: FolderPrintOptions } | RejectedOperation;

export type LoadFolderPrintOptions = (
  guestId: string,
) => Promise<FolderPrintOptionsResult>;

export const FOLDER_UNAVAILABLE_MESSAGE =
  "No pudimos preparar la carpeta. Volvé a intentarlo.";

// RF-DOC-02: la carpeta del huésped en PDF, con las epicrisis anuladas y los adjuntos elegidos.
export function buildGuestFolderPath(
  guestId: string,
  selection: FolderSelection = COMPLETE_FOLDER_SELECTION,
): string {
  const path = `${buildGuestPath(guestId)}/carpeta`;
  const query = new URLSearchParams();
  for (const key of ["annulledEpicrisisIds", "attachmentIds"] as const) {
    const ids = selection[key];
    if (ids !== null) {
      query.set(
        FOLDER_SELECTION_PARAMETERS[key],
        ids.join(FOLDER_SELECTION_SEPARATOR),
      );
    }
  }
  const queryText = query.toString();
  return queryText ? `${path}?${queryText}` : path;
}

function readSelectedIds(
  searchParams: URLSearchParams,
  parameter: string,
): string[] | null {
  const value = searchParams.get(parameter);
  if (value === null) {
    return null;
  }
  return value.split(FOLDER_SELECTION_SEPARATOR).filter((id) => id !== "");
}

export function parseFolderSelection(
  searchParams: URLSearchParams,
): FolderSelection {
  return {
    annulledEpicrisisIds: readSelectedIds(
      searchParams,
      FOLDER_SELECTION_PARAMETERS.annulledEpicrisisIds,
    ),
    attachmentIds: readSelectedIds(
      searchParams,
      FOLDER_SELECTION_PARAMETERS.attachmentIds,
    ),
  };
}

export const guestIdSchema = z.uuid();

export const GUEST_TAB_PARAMETER = "pestana";

export const GUEST_TABS = [
  "internacion",
  "evolucion-diaria",
  "indicaciones",
  "evaluaciones",
  "reunion-de-equipo",
] as const;

export type GuestTab = (typeof GUEST_TABS)[number];

export const DEFAULT_GUEST_TAB: GuestTab = "internacion";

export function buildGuestEvaluationsPath(guestId: string): string {
  const tabParameter: GuestTab = "evaluaciones";
  return `${buildGuestPath(guestId)}?${GUEST_TAB_PARAMETER}=${tabParameter}`;
}

export function parseGuestTab(searchParams: SearchParams): GuestTab {
  const requestedTab = readSearchParam(searchParams, GUEST_TAB_PARAMETER);
  return (
    GUEST_TABS.find((guestTab) => guestTab === requestedTab) ??
    DEFAULT_GUEST_TAB
  );
}

export const OTHER_HOSPITALIZATION_REASON_MAX_LENGTH = 500;

export const guestDetailsSchema = z.object({
  hospitalizationDate: pastOrTodayDateSchema("La fecha de internación"),
  firstName: requiredTextSchema("El nombre", PERSON_NAME_LIMITS),
  lastName: requiredTextSchema("El apellido", PERSON_NAME_LIMITS),
  birthDate: pastOrTodayDateSchema("La fecha de nacimiento"),
  dni: dniSchema,
  address: requiredTextSchema("La dirección", ADDRESS_LIMITS),
  healthInsuranceOptionId: optionalOptionIdSchema,
  healthInsuranceMemberNumber: optionalTextSchema(
    "El número de afiliado",
    HEALTH_INSURANCE_MEMBER_NUMBER_MAX_LENGTH,
  ),
  hospitalizationReasonOptionIds: optionIdsSchema,
  otherHospitalizationReason: optionalTextSchema(
    "El otro motivo de internación",
    OTHER_HOSPITALIZATION_REASON_MAX_LENGTH,
  ),
  uncontrolledSymptomOptionIds: optionIdsSchema,
});

export type GuestDetailsInput = z.input<typeof guestDetailsSchema>;
export type GuestDetails = z.output<typeof guestDetailsSchema>;
export type GuestField = keyof GuestDetailsInput;

export function buildEmptyGuest(today: string): GuestDetailsInput {
  return {
    hospitalizationDate: today,
    firstName: "",
    lastName: "",
    birthDate: "",
    dni: "",
    address: "",
    healthInsuranceOptionId: "",
    healthInsuranceMemberNumber: "",
    hospitalizationReasonOptionIds: [],
    otherHospitalizationReason: "",
    uncontrolledSymptomOptionIds: [],
  };
}

export const GUESTS_TABLE_KEY = "guests";

export const GUESTS_EXPORT_PATH = "/huespedes/exportar";
export const GUESTS_EXPORT_FILE_NAME = "huespedes";

export const ORIGIN_FILTER_PARAMETER = "origen";

export const GUEST_ORIGIN_LABELS: Record<GuestOrigin, string> = {
  admission: "Admisión",
  manual: "Sin entrevista",
};

const ORIGIN_FILTER_VALUES = [
  { origin: "admission", value: "admision" },
  { origin: "manual", value: "sin-entrevista" },
] as const satisfies readonly { origin: GuestOrigin; value: string }[];

export const ORIGIN_FILTER_OPTIONS = ORIGIN_FILTER_VALUES.map(
  ({ origin, value }) => ({ value, label: GUEST_ORIGIN_LABELS[origin] }),
);

export const GUEST_SORT_KEYS = [
  "hospitalizationDate",
  "guestName",
  "dni",
  "createdAt",
] as const;

export type GuestSortKey = (typeof GUEST_SORT_KEYS)[number];

export const DEFAULT_GUEST_SORT: ListSort<GuestSortKey> = {
  key: "hospitalizationDate",
  isDescending: true,
};

export type GuestListQuery = ListQuery<GuestSortKey> & {
  origin: GuestOrigin | null;
};

function parseOriginFilter(value: string | undefined): GuestOrigin | null {
  return (
    ORIGIN_FILTER_VALUES.find((filter) => filter.value === value)?.origin ??
    null
  );
}

export function toOriginFilterValue(origin: GuestOrigin | null): string | null {
  return (
    ORIGIN_FILTER_VALUES.find((filter) => filter.origin === origin)?.value ??
    null
  );
}

export function parseGuestListQuery(
  searchParams: SearchParams,
): GuestListQuery {
  return {
    ...parseListQuery(searchParams, GUEST_SORT_KEYS, DEFAULT_GUEST_SORT),
    origin: parseOriginFilter(
      readSearchParam(searchParams, ORIGIN_FILTER_PARAMETER),
    ),
  };
}
