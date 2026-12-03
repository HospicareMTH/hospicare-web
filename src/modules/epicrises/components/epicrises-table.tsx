"use client";

import {
  Cancel01Icon,
  FileValidationIcon,
  PencilEdit02Icon,
  PrinterIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { RowAction } from "@/components/shared/data-table/action-table-row";
import {
  DataTable,
  type DataTableColumn,
} from "@/components/shared/data-table/data-table";
import { ExportSpreadsheetButton } from "@/components/shared/data-table/export-spreadsheet-button";
import { FilterSelect } from "@/components/shared/data-table/filter-select";
import {
  type SaveHiddenColumnsAction,
  saveHiddenColumnsWith,
} from "@/components/shared/data-table/save-hidden-columns";
import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatIsoDate } from "@/platform/dates";
import { formatDni } from "@/platform/dni";
import type { ListPage } from "@/platform/list-query";

import {
  buildEditEpicrisisPath,
  buildEpicrisisPdfPath,
  buildEpicrisisPath,
  DEFAULT_EPICRISIS_SORT,
  EPICRISES_EXPORT_PATH,
  EPICRISES_TABLE_KEY,
  EPICRISIS_REASON_LABELS,
  EPICRISIS_STATUS_LABELS,
  NEW_EPICRISIS_PATH,
  type EpicrisisListQuery,
  type EpicrisisSortKey,
  type EpicrisisStatus,
  STATUS_FILTER_OPTIONS,
  STATUS_FILTER_PARAMETER,
  toStatusFilterValue,
} from "../schemas";
import type { EpicrisisListItem } from "../service";
import { AnnulEpicrisisDialog } from "./annul-epicrisis-dialog";

const SEARCH_LABEL = "Buscar epicrisis";

const STATUS_BADGE_VARIANTS: Record<
  EpicrisisStatus,
  "secondary" | "outline" | "destructive"
> = {
  editable: "secondary",
  firm: "outline",
  annulled: "destructive",
};

function describeEpicrisisCount(count: number): string {
  return `${count} epicrisis`;
}

function describeEmptyList(query: EpicrisisListQuery): string {
  if (query.search) {
    return `Ninguna epicrisis coincide con “${query.search}”.`;
  }
  if (query.status) {
    return "Ninguna epicrisis coincide con el estado elegido.";
  }
  return "Todavía no hay epicrisis emitidas.";
}

const COLUMNS: DataTableColumn<EpicrisisListItem, EpicrisisSortKey>[] = [
  {
    id: "guest",
    label: "Huésped",
    sortKey: "guestName",
    canHide: false,
    cellClassName: "whitespace-normal font-medium",
    cell: (epicrisis) => epicrisis.guestFullName,
  },
  {
    id: "dni",
    label: "DNI",
    className: "hidden @lg:table-cell",
    cellClassName: "tabular-nums",
    cell: (epicrisis) => formatDni(epicrisis.guestDni),
  },
  {
    id: "reason",
    label: "Motivo",
    cell: (epicrisis) => EPICRISIS_REASON_LABELS[epicrisis.reason],
  },
  {
    id: "careEndDate",
    label: "Fin de atención",
    sortKey: "careEndDate",
    className: "hidden @lg:table-cell",
    cellClassName: "tabular-nums",
    cell: (epicrisis) => formatIsoDate(epicrisis.careEndDate),
  },
  {
    id: "healthInsurance",
    label: "Obra social",
    className: "hidden @3xl:table-cell",
    cellClassName: "whitespace-normal",
    cell: (epicrisis) => epicrisis.healthInsuranceLabel,
  },
  {
    id: "issuedAt",
    label: "Emitida",
    sortKey: "issuedAt",
    className: "hidden @3xl:table-cell",
    cellClassName: "tabular-nums text-muted-foreground",
    cell: (epicrisis) => formatDateTime(epicrisis.issuedAt),
  },
  {
    id: "issuer",
    label: "Emitida por",
    className: "hidden @5xl:table-cell",
    cellClassName: "whitespace-normal",
    cell: (epicrisis) => epicrisis.issuerName,
  },
  {
    id: "status",
    label: "Estado",
    sortKey: "status",
    cell: (epicrisis) => (
      <Badge variant={STATUS_BADGE_VARIANTS[epicrisis.status]}>
        {EPICRISIS_STATUS_LABELS[epicrisis.status]}
      </Badge>
    ),
  },
];

export function EpicrisesTable({
  page,
  query,
  hiddenColumns,
  saveHiddenColumnsAction,
  canIssue,
  canExport,
  editableEpicrisisIds,
  annullableEpicrisisIds,
}: {
  page: ListPage<EpicrisisListItem>;
  query: EpicrisisListQuery;
  hiddenColumns: string[];
  saveHiddenColumnsAction: SaveHiddenColumnsAction;
  canIssue: boolean;
  canExport: boolean;
  editableEpicrisisIds: readonly string[];
  annullableEpicrisisIds: readonly string[];
}) {
  const router = useRouter();
  const [epicrisisToAnnul, setEpicrisisToAnnul] =
    useState<EpicrisisListItem | null>(null);

  function openEpicrisis(epicrisis: EpicrisisListItem) {
    router.push(buildEpicrisisPath(epicrisis.id));
  }

  function getEpicrisisActions(epicrisis: EpicrisisListItem): RowAction[] {
    const actions: RowAction[] = [
      {
        label: "Ver epicrisis",
        icon: ViewIcon,
        isDestructive: false,
        open: () => openEpicrisis(epicrisis),
      },
      {
        label: "Imprimir",
        icon: PrinterIcon,
        isDestructive: false,
        open: () =>
          window.open(
            buildEpicrisisPdfPath(epicrisis.id),
            "_blank",
            "noopener",
          ),
      },
    ];
    if (editableEpicrisisIds.includes(epicrisis.id)) {
      actions.push({
        label: "Editar",
        icon: PencilEdit02Icon,
        isDestructive: false,
        open: () => router.push(buildEditEpicrisisPath(epicrisis.id)),
      });
    }
    if (annullableEpicrisisIds.includes(epicrisis.id)) {
      actions.push({
        label: "Anular",
        icon: Cancel01Icon,
        isDestructive: true,
        open: () => setEpicrisisToAnnul(epicrisis),
      });
    }
    return actions;
  }

  return (
    <>
      <DataTable
        columns={COLUMNS}
        page={page}
        query={query}
        defaultSort={DEFAULT_EPICRISIS_SORT}
        searchLabel={SEARCH_LABEL}
        filters={
          <FilterSelect
            label="Filtrar por estado"
            allLabel="Todos los estados"
            parameter={STATUS_FILTER_PARAMETER}
            value={toStatusFilterValue(query.status)}
            options={STATUS_FILTER_OPTIONS}
          />
        }
        action={
          <>
            {canExport && (
              <ExportSpreadsheetButton exportPath={EPICRISES_EXPORT_PATH} />
            )}
            {canIssue && (
              <Button asChild className={DIALOG_BUTTON_CLASS_NAME}>
                <Link href={NEW_EPICRISIS_PATH}>
                  <HugeiconsIcon
                    icon={FileValidationIcon}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  Emitir epicrisis
                </Link>
              </Button>
            )}
          </>
        }
        emptyMessage={describeEmptyList(query)}
        totalLabel={describeEpicrisisCount(page.totalCount)}
        paginationLabel="Páginas de epicrisis"
        getRowActions={getEpicrisisActions}
        onOpenRow={openEpicrisis}
        getActionsLabel={(epicrisis) =>
          `Acciones de ${epicrisis.guestFullName}`
        }
        hiddenColumns={hiddenColumns}
        onHiddenColumnsChange={(columns) =>
          saveHiddenColumnsWith(
            saveHiddenColumnsAction,
            EPICRISES_TABLE_KEY,
            columns,
          )
        }
      />
      {epicrisisToAnnul && (
        <AnnulEpicrisisDialog
          epicrisis={epicrisisToAnnul}
          onClose={() => setEpicrisisToAnnul(null)}
        />
      )}
    </>
  );
}
