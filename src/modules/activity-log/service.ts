import type { SectionColor } from "@/components/shared/navigation";
import {
  findUserIdsByName,
  findUserNames,
  hasPermission,
  type UserAccess,
} from "@/modules/access";
import {
  type AuditEntryRecord,
  type AuditEntrySearch,
  type AuditEntryTextMatch,
  type AuditStatus,
  countAuditEntries,
  listAuditEntries,
  recordListExport,
} from "@/modules/audit";
import {
  type AttachmentTargetKind,
  findAttachmentTargetKinds,
} from "@/modules/attachments";
import {
  formatListSort,
  type ListPage,
  readInBatches,
  resolvePageWindow,
} from "@/platform/list-query";
import {
  type RenderedSpreadsheet,
  renderSpreadsheet,
  type SpreadsheetColumn,
} from "@/platform/spreadsheet";

import {
  findActionsWithLabelContaining,
  isSystemActorMatching,
  labelAction,
  labelResource,
  OPERATION_LABELS,
  STATUS_LABELS,
  SYSTEM_ACTOR_LABEL,
} from "./labels";
import type { ActivityLogListQuery } from "./schemas";
import { ATTACHMENT_RESOURCE, findEntrySectionColor } from "./section-colors";

export type ActivityLogEntry = {
  id: string;
  occurredAt: Date;
  actionLabel: string;
  operationLabel: string;
  resourceLabel: string;
  actorName: string;
  targetUserName: string | null;
  status: AuditStatus;
  statusLabel: string;
  ipAddress: string | null;
  userAgent: string | null;
  sectionColor: SectionColor | null;
};

export type ActivityLogList = ListPage<ActivityLogEntry>;

async function buildTextMatch(
  searchTerm: string,
): Promise<AuditEntryTextMatch | null> {
  if (!searchTerm) {
    return null;
  }
  return {
    actions: findActionsWithLabelContaining(searchTerm),
    actorUserIds: await findUserIdsByName(searchTerm),
    includesEntriesWithoutActor: isSystemActorMatching(searchTerm),
  };
}

function toActivityLogEntry(
  record: AuditEntryRecord,
  userNames: ReadonlyMap<string, string>,
  attachmentTargetKinds: ReadonlyMap<string, AttachmentTargetKind>,
): ActivityLogEntry {
  return {
    id: String(record.id),
    occurredAt: record.occurredAt,
    actionLabel: labelAction(record.action, record.resource, record.operation),
    operationLabel: OPERATION_LABELS[record.operation],
    resourceLabel: labelResource(record.resource),
    actorName:
      (record.actorUserId && userNames.get(record.actorUserId)) ||
      SYSTEM_ACTOR_LABEL,
    targetUserName: record.targetUserId
      ? (userNames.get(record.targetUserId) ?? null)
      : null,
    status: record.status,
    statusLabel: STATUS_LABELS[record.status],
    ipAddress: record.ipAddress,
    userAgent: record.userAgent,
    sectionColor: findEntrySectionColor(record, attachmentTargetKinds),
  };
}

function collectUserIds(records: readonly AuditEntryRecord[]): string[] {
  return records.flatMap(({ actorUserId, targetUserId }) =>
    [actorUserId, targetUserId].filter((userId) => userId !== null),
  );
}

function collectAttachmentIds(records: readonly AuditEntryRecord[]): string[] {
  return records.flatMap(({ resource, resourceId }) =>
    resource === ATTACHMENT_RESOURCE && resourceId ? [resourceId] : [],
  );
}

function toAuditEntrySearch(
  query: ActivityLogListQuery,
  textMatch: AuditEntryTextMatch | null,
): AuditEntrySearch {
  return {
    textMatch,
    operation: query.operation,
    resource: query.resource,
    isNewestFirst: query.sort.isDescending,
  };
}

async function toActivityLogEntries(
  records: readonly AuditEntryRecord[],
): Promise<ActivityLogEntry[]> {
  const [userNames, attachmentTargetKinds] = await Promise.all([
    findUserNames(collectUserIds(records)),
    findAttachmentTargetKinds(collectAttachmentIds(records)),
  ]);
  return records.map((record) =>
    toActivityLogEntry(record, userNames, attachmentTargetKinds),
  );
}

export async function searchActivityLog(
  access: UserAccess,
  query: ActivityLogListQuery,
): Promise<ActivityLogList | null> {
  if (!hasPermission(access, "admin.logs.view")) {
    return null;
  }
  const search = toAuditEntrySearch(query, await buildTextMatch(query.search));
  const totalCount = await countAuditEntries(search);
  const window = resolvePageWindow(totalCount, query.page, query.pageSize);
  const records = await listAuditEntries(search, {
    offset: window.offset,
    limit: query.pageSize,
  });

  return {
    items: await toActivityLogEntries(records),
    totalCount,
    page: window.page,
    pageCount: window.pageCount,
    pageSize: query.pageSize,
  };
}

const ACTIVITY_LOG_EXPORT_COLUMNS: SpreadsheetColumn<ActivityLogEntry>[] = [
  {
    kind: "dateTime",
    header: "Fecha",
    width: 18,
    value: (entry) => entry.occurredAt,
  },
  {
    kind: "text",
    header: "Acción",
    width: 36,
    value: (entry) => entry.actionLabel,
  },
  {
    kind: "text",
    header: "Responsable",
    width: 28,
    value: (entry) => entry.actorName,
  },
  {
    kind: "text",
    header: "Estado",
    width: 14,
    value: (entry) => entry.statusLabel,
  },
  {
    kind: "text",
    header: "Operación",
    width: 16,
    value: (entry) => entry.operationLabel,
  },
  {
    kind: "text",
    header: "Recurso",
    width: 28,
    value: (entry) => entry.resourceLabel,
  },
  {
    kind: "text",
    header: "Usuario afectado",
    width: 28,
    value: (entry) => entry.targetUserName,
  },
  { kind: "text", header: "IP", width: 18, value: (entry) => entry.ipAddress },
  {
    kind: "text",
    header: "Navegador",
    width: 40,
    value: (entry) => entry.userAgent,
  },
];

export const ACTIVITY_LOG_LIST_EXPORTED_ACTION = "audit_log.list_exported";

// RF-LOG-02 y RF-TAB-02: todas las entradas de la búsqueda; la exportación también queda registrada.
export async function exportActivityLog(
  actorUserId: string,
  query: ActivityLogListQuery,
  client: { ipAddress: string | null; userAgent: string | null },
): Promise<RenderedSpreadsheet> {
  const search = toAuditEntrySearch(query, await buildTextMatch(query.search));
  const spreadsheet = await renderSpreadsheet({
    sheetName: "Registro de actividad",
    columns: ACTIVITY_LOG_EXPORT_COLUMNS,
    batches: readInBatches(async (window) =>
      toActivityLogEntries(await listAuditEntries(search, window)),
    ),
  });
  await recordListExport({
    action: ACTIVITY_LOG_LIST_EXPORTED_ACTION,
    resource: "audit_log",
    actorUserId,
    ...client,
    details: {
      search: query.search,
      filters: { operation: query.operation, resource: query.resource },
      sort: formatListSort(query.sort),
      rowCount: spreadsheet.rowCount,
    },
  });
  return spreadsheet;
}
