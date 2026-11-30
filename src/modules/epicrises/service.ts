import { toDniSearchTerm } from "@/platform/dni";
import { type ListPage, resolvePageWindow } from "@/platform/list-query";

import {
  countEpicrisisRecords,
  type EpicrisisSearch,
  listEpicrisisRecords,
} from "./repository";
import type { EpicrisisListQuery, EpicrisisStatus } from "./schemas";
import type { EpicrisisReason } from "./tables";

export type EpicrisisListItem = {
  id: string;
  guestFullName: string;
  guestDni: string;
  reason: EpicrisisReason;
  careEndDate: string;
  healthInsuranceLabel: string | null;
  issuerName: string;
  issuedAt: Date;
  status: EpicrisisStatus;
};

export async function searchEpicrises(
  query: EpicrisisListQuery,
): Promise<ListPage<EpicrisisListItem>> {
  const search: EpicrisisSearch = {
    ...query,
    searchTerm: toDniSearchTerm(query.search),
  };
  const totalCount = await countEpicrisisRecords(search);
  const window = resolvePageWindow(totalCount, query.page, query.pageSize);
  const records = await listEpicrisisRecords(search, {
    offset: window.offset,
    limit: query.pageSize,
  });

  return {
    items: records.map((record) => ({
      id: record.id,
      guestFullName: `${record.guestFirstName} ${record.guestLastName}`,
      guestDni: record.guestDni,
      reason: record.reason,
      careEndDate: record.careEndDate,
      healthInsuranceLabel: record.healthInsuranceLabel,
      issuerName: record.issuerName,
      issuedAt: record.createdAt,
      status: record.status,
    })),
    totalCount,
    page: window.page,
    pageCount: window.pageCount,
    pageSize: query.pageSize,
  };
}
