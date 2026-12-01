import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  isNull,
  type SQL,
  sql,
} from "drizzle-orm";

import {
  type DatabaseTransaction,
  getDatabase,
} from "@/platform/database/client";
import {
  containsNormalizedTextSql,
  normalizeTextSql,
} from "@/platform/database/text-normalization";

import type {
  EpicrisisListQuery,
  EpicrisisSortKey,
  EpicrisisStatus,
} from "./schemas";
import {
  type EpicrisisReason,
  epicrises,
  epicrisisSedationMedications,
  epicrisisSedationReasons,
} from "./tables";

export type EpicrisisSearch = Omit<EpicrisisListQuery, "search"> & {
  searchTerm: string;
};

export type EpicrisisListRecord = {
  id: string;
  guestFirstName: string;
  guestLastName: string;
  guestDni: string;
  reason: EpicrisisReason;
  careEndDate: string;
  healthInsuranceLabel: string | null;
  issuerName: string;
  createdAt: Date;
  status: EpicrisisStatus;
};

// RF-EPI-08: la vigencia se mide con la hora de la base, la misma para filtrar y para mostrar.
const STATUS_SQL = sql<EpicrisisStatus>`case
  when ${epicrises.annulledAt} is not null then 'annulled'
  when ${epicrises.editableUntil} > now() then 'editable'
  else 'firm'
end`;

const STATUS_ORDER_SQL = sql`case
  when ${epicrises.annulledAt} is not null then 3
  when ${epicrises.editableUntil} > now() then 1
  else 2
end`;

const LIST_COLUMNS = {
  id: epicrises.id,
  guestFirstName: epicrises.guestFirstName,
  guestLastName: epicrises.guestLastName,
  guestDni: epicrises.guestDni,
  reason: epicrises.reason,
  careEndDate: epicrises.careEndDate,
  healthInsuranceLabel: epicrises.healthInsuranceLabel,
  issuerName: epicrises.issuerName,
  createdAt: epicrises.createdAt,
  status: STATUS_SQL,
};

const SEARCHABLE_TEXT = normalizeTextSql(
  sql`concat_ws(' ',
    ${epicrises.guestFirstName}, ${epicrises.guestLastName}, ${epicrises.guestDni},
    ${epicrises.healthInsuranceLabel},
    ${epicrises.oncologicalDisease}, ${epicrises.metastasis}, ${epicrises.nonOncologicalDisease},
    ${epicrises.issuerName})`,
);

const SORT_EXPRESSIONS: Record<EpicrisisSortKey, SQL[]> = {
  issuedAt: [sql`${epicrises.createdAt}`],
  guestName: [
    normalizeTextSql(sql`${epicrises.guestFirstName}`),
    normalizeTextSql(sql`${epicrises.guestLastName}`),
  ],
  careEndDate: [sql`${epicrises.careEndDate}`],
  status: [STATUS_ORDER_SQL],
};

function buildListFilter({
  searchTerm,
  status,
}: EpicrisisSearch): SQL | undefined {
  return and(
    searchTerm
      ? containsNormalizedTextSql(SEARCHABLE_TEXT, searchTerm)
      : undefined,
    status ? sql`${STATUS_SQL} = ${status}` : undefined,
  );
}

export async function countEpicrisisRecords(
  search: EpicrisisSearch,
): Promise<number> {
  const [result] = await getDatabase()
    .select({ total: count() })
    .from(epicrises)
    .where(buildListFilter(search));
  return result?.total ?? 0;
}

export function listEpicrisisRecords(
  search: EpicrisisSearch,
  { offset, limit }: { offset: number; limit: number },
): Promise<EpicrisisListRecord[]> {
  const direction = search.sort.isDescending ? desc : asc;
  return getDatabase()
    .select(LIST_COLUMNS)
    .from(epicrises)
    .where(buildListFilter(search))
    .orderBy(
      ...SORT_EXPRESSIONS[search.sort.key].map((expression) =>
        direction(expression),
      ),
      asc(epicrises.id),
    )
    .offset(offset)
    .limit(limit);
}

export type EpicrisisRecord = typeof epicrises.$inferSelect & {
  status: EpicrisisStatus;
};

export async function findEpicrisisRecord(
  epicrisisId: string,
): Promise<EpicrisisRecord | null> {
  const [record] = await getDatabase()
    .select({ ...getTableColumns(epicrises), status: STATUS_SQL })
    .from(epicrises)
    .where(eq(epicrises.id, epicrisisId));
  return record ?? null;
}

export type SedationSelections = {
  medicationLabels: string[];
  reasonLabels: string[];
};

export async function findSedationSelections(
  epicrisisId: string,
): Promise<SedationSelections> {
  const medications = await getDatabase()
    .select({ label: epicrisisSedationMedications.optionLabel })
    .from(epicrisisSedationMedications)
    .where(eq(epicrisisSedationMedications.epicrisisId, epicrisisId))
    .orderBy(asc(epicrisisSedationMedications.optionLabel));
  const reasons = await getDatabase()
    .select({ label: epicrisisSedationReasons.optionLabel })
    .from(epicrisisSedationReasons)
    .where(eq(epicrisisSedationReasons.epicrisisId, epicrisisId))
    .orderBy(asc(epicrisisSedationReasons.optionLabel));
  return {
    medicationLabels: medications.map(({ label }) => label),
    reasonLabels: reasons.map(({ label }) => label),
  };
}

export type ActiveEpicrisisRecord = {
  id: string;
  reason: EpicrisisReason;
  createdAt: Date;
};

export async function findActiveEpicrisisOfGuest(
  guestId: string,
): Promise<ActiveEpicrisisRecord | null> {
  const [record] = await getDatabase()
    .select({
      id: epicrises.id,
      reason: epicrises.reason,
      createdAt: epicrises.createdAt,
    })
    .from(epicrises)
    .where(and(eq(epicrises.guestId, guestId), isNull(epicrises.annulledAt)));
  return record ?? null;
}

export type NewEpicrisisRecord = typeof epicrises.$inferInsert;

export async function insertEpicrisisRecord(
  transaction: DatabaseTransaction,
  record: NewEpicrisisRecord,
): Promise<string> {
  const [epicrisis] = await transaction
    .insert(epicrises)
    .values(record)
    .returning({ id: epicrises.id });
  if (!epicrisis) {
    throw new Error("La base no devolvió la epicrisis emitida.");
  }
  return epicrisis.id;
}

export type SelectedOption = { optionId: string; optionLabel: string };

export async function insertSedationSelections(
  transaction: DatabaseTransaction,
  epicrisisId: string,
  {
    medications,
    reasons,
  }: { medications: SelectedOption[]; reasons: SelectedOption[] },
): Promise<void> {
  if (medications.length > 0) {
    await transaction
      .insert(epicrisisSedationMedications)
      .values(medications.map((option) => ({ epicrisisId, ...option })));
  }
  if (reasons.length > 0) {
    await transaction
      .insert(epicrisisSedationReasons)
      .values(reasons.map((option) => ({ epicrisisId, ...option })));
  }
}
