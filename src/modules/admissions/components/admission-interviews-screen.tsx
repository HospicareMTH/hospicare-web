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
  ADMISSION_INTERVIEWS_TABLE_KEY,
  parseAdmissionInterviewListQuery,
} from "../schemas";
import {
  type FindInterviewIdsWithClosedGuest,
  searchAdmissionInterviews,
} from "../service";
import { AdmissionInterviewsTable } from "./admission-interviews-table";

type AdmissionInterviewsScreenProps = {
  searchParams: Promise<SearchParams>;
  findInterviewIdsWithClosedGuest: FindInterviewIdsWithClosedGuest;
};

async function AdmissionInterviewsContent({
  searchParams,
  findInterviewIdsWithClosedGuest,
}: AdmissionInterviewsScreenProps) {
  const { access } = await requirePermission("admissions.interviews.view");
  const query = parseAdmissionInterviewListQuery(await searchParams);
  const [interviewList, hiddenColumns] = await Promise.all([
    searchAdmissionInterviews(query),
    getHiddenColumns(access.userId, ADMISSION_INTERVIEWS_TABLE_KEY),
  ]);
  const closedInterviewIds = await findInterviewIdsWithClosedGuest(
    interviewList.page.items.map(({ id }) => id),
  );

  return (
    <AdmissionInterviewsTable
      interviewList={interviewList}
      query={query}
      hiddenColumns={hiddenColumns}
      saveHiddenColumnsAction={saveHiddenColumnsAction}
      canCreate={hasPermission(access, "admissions.interviews.create")}
      canUpdate={hasPermission(access, "admissions.interviews.update")}
      canAnnul={hasPermission(access, "admissions.interviews.annul")}
      canExport={hasPermission(access, "admissions.interviews.export")}
      closedInterviewIds={closedInterviewIds}
    />
  );
}

export function AdmissionInterviewsScreen(
  props: AdmissionInterviewsScreenProps,
) {
  return (
    <Suspense fallback={<DataTableSkeleton label="Cargando entrevistas…" />}>
      <AdmissionInterviewsContent {...props} />
    </Suspense>
  );
}
