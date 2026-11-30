import {
  type ListQuery,
  type ListSort,
  parseListQuery,
  readSearchParam,
  type SearchParams,
} from "@/platform/list-query";

import type { EpicrisisReason } from "./tables";

export const EPICRISES_TABLE_KEY = "epicrises";

export const EPICRISIS_REASON_LABELS: Record<EpicrisisReason, string> = {
  discharge: "Alta",
  death: "Fallecimiento",
};

// Sección 8.2: activa editable, activa firme o anulada; el orden también ordena el listado.
export const EPICRISIS_STATUSES = ["editable", "firm", "annulled"] as const;

export type EpicrisisStatus = (typeof EPICRISIS_STATUSES)[number];

export const EPICRISIS_STATUS_LABELS: Record<EpicrisisStatus, string> = {
  editable: "Editable",
  firm: "Firme",
  annulled: "Anulada",
};

export const STATUS_FILTER_PARAMETER = "estado";

const STATUS_FILTER_VALUES = [
  { status: "editable", value: "editable" },
  { status: "firm", value: "firme" },
  { status: "annulled", value: "anulada" },
] as const satisfies readonly { status: EpicrisisStatus; value: string }[];

export const STATUS_FILTER_OPTIONS = STATUS_FILTER_VALUES.map(
  ({ status, value }) => ({ value, label: EPICRISIS_STATUS_LABELS[status] }),
);

export const EPICRISIS_SORT_KEYS = [
  "issuedAt",
  "guestName",
  "careEndDate",
  "status",
] as const;

export type EpicrisisSortKey = (typeof EPICRISIS_SORT_KEYS)[number];

export const DEFAULT_EPICRISIS_SORT: ListSort<EpicrisisSortKey> = {
  key: "issuedAt",
  isDescending: true,
};

export type EpicrisisListQuery = ListQuery<EpicrisisSortKey> & {
  status: EpicrisisStatus | null;
};

function parseStatusFilter(value: string | undefined): EpicrisisStatus | null {
  return (
    STATUS_FILTER_VALUES.find((filter) => filter.value === value)?.status ??
    null
  );
}

export function toStatusFilterValue(
  status: EpicrisisStatus | null,
): string | null {
  return (
    STATUS_FILTER_VALUES.find((filter) => filter.status === status)?.value ??
    null
  );
}

export function parseEpicrisisListQuery(
  searchParams: SearchParams,
): EpicrisisListQuery {
  return {
    ...parseListQuery(
      searchParams,
      EPICRISIS_SORT_KEYS,
      DEFAULT_EPICRISIS_SORT,
    ),
    status: parseStatusFilter(
      readSearchParam(searchParams, STATUS_FILTER_PARAMETER),
    ),
  };
}
