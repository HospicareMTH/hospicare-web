import { findUserNames } from "@/modules/access";
import { toDniSearchTerm } from "@/platform/dni";
import { type ListPage, resolvePageWindow } from "@/platform/list-query";

import {
  countEpicrisisRecords,
  type EpicrisisRecord,
  type EpicrisisSearch,
  findActiveEpicrisisOfGuest,
  findEpicrisisRecord,
  findSedationSelections,
  listEpicrisisRecords,
  type SedationSelections,
} from "./repository";
import {
  type EpicrisisListQuery,
  type EpicrisisStatus,
  epicrisisIdSchema,
} from "./schemas";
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

type RecordEvent = { occurredAt: Date; actorName: string | null };

export type EpicrisisView = Omit<
  EpicrisisRecord,
  "updatedByUserId" | "annulledByUserId" | "annulledAt" | "annulmentReason"
> & {
  sedation: SedationSelections;
  lastUpdate: RecordEvent | null;
  annulment: (RecordEvent & { reason: string }) | null;
};

function toRecordEvent(
  occurredAt: Date,
  actorUserId: string | null,
  userNames: ReadonlyMap<string, string>,
): RecordEvent {
  return {
    occurredAt,
    actorName: actorUserId ? (userNames.get(actorUserId) ?? null) : null,
  };
}

export async function findEpicrisis(
  candidateId: string,
): Promise<EpicrisisView | null> {
  const parsedId = epicrisisIdSchema.safeParse(candidateId);
  if (!parsedId.success) {
    return null;
  }
  const record = await findEpicrisisRecord(parsedId.data);
  if (!record) {
    return null;
  }
  const {
    updatedByUserId,
    annulledByUserId,
    annulledAt,
    annulmentReason,
    ...details
  } = record;
  const actorIds = [updatedByUserId, annulledByUserId].filter(
    (userId) => userId !== null,
  );
  const [userNames, sedation] = await Promise.all([
    findUserNames(actorIds),
    findSedationSelections(record.id),
  ]);
  const wasUpdated = record.updatedAt.getTime() !== record.createdAt.getTime();
  return {
    ...details,
    sedation,
    lastUpdate: wasUpdated
      ? toRecordEvent(record.updatedAt, updatedByUserId, userNames)
      : null,
    annulment:
      annulledAt && annulmentReason
        ? {
            ...toRecordEvent(annulledAt, annulledByUserId, userNames),
            reason: annulmentReason,
          }
        : null,
  };
}

export type ActiveEpicrisisSummary = {
  id: string;
  reason: EpicrisisReason;
  issuedAt: Date;
};

export async function findActiveEpicrisisSummary(
  guestId: string,
): Promise<ActiveEpicrisisSummary | null> {
  const record = await findActiveEpicrisisOfGuest(guestId);
  if (!record) {
    return null;
  }
  return { id: record.id, reason: record.reason, issuedAt: record.createdAt };
}
