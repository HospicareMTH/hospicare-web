import { Suspense } from "react";

import { DataTableSkeleton } from "@/components/shared/data-table/data-table-skeleton";
import {
  getHiddenColumns,
  hasPermission,
  requirePermission,
  saveHiddenColumnsAction,
} from "@/modules/access";
import type { SearchParams } from "@/platform/list-query";

import {
  GUESTS_TABLE_KEY,
  type LoadFolderPrintOptions,
  parseGuestListQuery,
} from "../schemas";
import { searchGuests } from "../service";
import { GuestsTable } from "./guests-table";

type GuestsScreenProps = {
  searchParams: Promise<SearchParams>;
  loadFolderPrintOptions: LoadFolderPrintOptions;
};

async function GuestsContent({
  searchParams,
  loadFolderPrintOptions,
}: GuestsScreenProps) {
  const { access } = await requirePermission("guests.records.view");
  const query = parseGuestListQuery(await searchParams);
  const [page, hiddenColumns] = await Promise.all([
    searchGuests(query),
    getHiddenColumns(access.userId, GUESTS_TABLE_KEY),
  ]);

  return (
    <GuestsTable
      page={page}
      query={query}
      hiddenColumns={hiddenColumns}
      saveHiddenColumnsAction={saveHiddenColumnsAction}
      canCreateManually={hasPermission(access, "guests.records.manual_create")}
      canUpdate={hasPermission(access, "guests.records.update")}
      canAnnul={hasPermission(access, "guests.records.annul")}
      canPrintFolder={hasPermission(access, "guests.folders.print")}
      loadFolderPrintOptions={loadFolderPrintOptions}
      canExport={hasPermission(access, "guests.records.export")}
    />
  );
}

export function GuestsScreen(props: GuestsScreenProps) {
  return (
    <Suspense fallback={<DataTableSkeleton label="Cargando huéspedes…" />}>
      <GuestsContent {...props} />
    </Suspense>
  );
}
