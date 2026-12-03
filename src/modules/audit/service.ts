import type { DatabaseTransaction } from "@/platform/database/client";

import {
  type AuditEntryRecord,
  type AuditEntrySearch,
  countActionRecordsSince,
  countAuditEntryRecords,
  countAuditEntryRecordsSince,
  insertAuditEntry,
  insertAuditEntryInTransaction,
  listActionActorRecords,
  listAuditEntryRecords,
} from "./repository";

export function countAuditEntries(search: AuditEntrySearch): Promise<number> {
  return countAuditEntryRecords(search);
}

export function countAuditEntriesSince(windowStart: Date): Promise<number> {
  return countAuditEntryRecordsSince(windowStart);
}

export function countActionsSince(
  actions: readonly string[],
  windowStart: Date,
): Promise<number> {
  return countActionRecordsSince(actions, windowStart);
}

export function listAuditEntries(
  search: AuditEntrySearch,
  window: { offset: number; limit: number },
): Promise<AuditEntryRecord[]> {
  return listAuditEntryRecords(search, window);
}

// R-12: algunas tablas no guardan quién hizo un cambio; lo sabe el registro de actividad.
// Sin entrada, el registro no figura; con responsable null, la persona ya no tiene cuenta.
export async function findLatestActionActors(
  action: string,
  resourceIds: readonly string[],
): Promise<Map<string, string | null>> {
  const records = await listActionActorRecords(action, resourceIds);
  const actors = new Map<string, string | null>();
  for (const { resourceId, actorUserId } of records) {
    if (resourceId) {
      actors.set(resourceId, actorUserId);
    }
  }
  return actors;
}

export const FAILED_SIGN_IN_ACTION = "session.sign_in_failed";

type FailedSignIn = {
  targetUserId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
};

export async function recordFailedSignIn({
  targetUserId,
  ipAddress,
  userAgent,
}: FailedSignIn): Promise<void> {
  await insertAuditEntry({
    action: FAILED_SIGN_IN_ACTION,
    operation: "session",
    resource: "session",
    actorUserId: null,
    targetUserId,
    status: "failure",
    ipAddress,
    userAgent,
  });
}

export const ROLE_PERMISSIONS_UPDATED_ACTION = "role.permissions_updated";

type RolePermissionsChange = {
  roleId: string;
  actorUserId: string;
  previousPermissions: readonly string[];
  nextPermissions: readonly string[];
};

function sortPermissions(permissions: readonly string[]): string[] {
  return [...permissions].sort();
}

export async function recordRolePermissionsChange(
  transaction: DatabaseTransaction,
  {
    roleId,
    actorUserId,
    previousPermissions,
    nextPermissions,
  }: RolePermissionsChange,
): Promise<void> {
  await insertAuditEntryInTransaction(transaction, {
    action: ROLE_PERMISSIONS_UPDATED_ACTION,
    operation: "update",
    resource: "role",
    resourceId: roleId,
    actorUserId,
    status: "success",
    previousValue: { permissions: sortPermissions(previousPermissions) },
    newValue: { permissions: sortPermissions(nextPermissions) },
  });
}

type DocumentAccess = {
  action: string;
  resource: string;
  resourceId: string;
  actorUserId: string;
  ipAddress: string | null;
  userAgent: string | null;
  details?: Record<string, number>;
};

// R-10 y SA-03: imprimir o abrir un documento clínico deja rastro, aunque no cambie ningún dato.
export async function recordDocumentAccess({
  action,
  resource,
  resourceId,
  actorUserId,
  ipAddress,
  userAgent,
  details,
}: DocumentAccess): Promise<void> {
  await insertAuditEntry({
    action,
    operation: "access",
    resource,
    resourceId,
    actorUserId,
    status: "success",
    ipAddress,
    userAgent,
    details,
  });
}

export type ListExportDetails = {
  search: string;
  filters: Record<string, string | null>;
  sort: string;
  rowCount: number;
};

type ListExport = {
  action: string;
  resource: string;
  actorUserId: string;
  ipAddress: string | null;
  userAgent: string | null;
  details: ListExportDetails;
};

// RF-TAB-02 y R-10: exportar un listado deja rastro de qué búsqueda se llevó y cuántas filas.
export async function recordListExport({
  action,
  resource,
  actorUserId,
  ipAddress,
  userAgent,
  details,
}: ListExport): Promise<void> {
  await insertAuditEntry({
    action,
    operation: "access",
    resource,
    resourceId: null,
    actorUserId,
    status: "success",
    ipAddress,
    userAgent,
    details,
  });
}
