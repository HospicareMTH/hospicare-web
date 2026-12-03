import { Suspense } from "react";

import { DataTableSkeleton } from "@/components/shared/data-table/data-table-skeleton";
import {
  getHiddenColumns,
  hasPermission,
  requirePermission,
  saveHiddenColumnsAction,
} from "@/modules/access";
import type { SearchParams } from "@/platform/list-query";

import { EPICRISES_TABLE_KEY, parseEpicrisisListQuery } from "../schemas";
import {
  findEpicrisisAnnulBlock,
  findEpicrisisEditBlock,
  searchEpicrises,
} from "../service";
import { EpicrisesTable } from "./epicrises-table";

async function EpicrisesContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { access } = await requirePermission("epicrises.records.view");
  const query = parseEpicrisisListQuery(await searchParams);
  const [page, hiddenColumns] = await Promise.all([
    searchEpicrises(query),
    getHiddenColumns(access.userId, EPICRISES_TABLE_KEY),
  ]);

  return (
    <EpicrisesTable
      page={page}
      query={query}
      hiddenColumns={hiddenColumns}
      saveHiddenColumnsAction={saveHiddenColumnsAction}
      canIssue={hasPermission(access, "epicrises.records.create")}
      canExport={hasPermission(access, "epicrises.records.export")}
      editableEpicrisisIds={page.items
        .filter(
          (epicrisis) => findEpicrisisEditBlock(access, epicrisis) === null,
        )
        .map((epicrisis) => epicrisis.id)}
      annullableEpicrisisIds={page.items
        .filter(
          (epicrisis) => findEpicrisisAnnulBlock(access, epicrisis) === null,
        )
        .map((epicrisis) => epicrisis.id)}
    />
  );
}

export function EpicrisesScreen({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<DataTableSkeleton label="Cargando epicrisis…" />}>
      <EpicrisesContent searchParams={searchParams} />
    </Suspense>
  );
}
