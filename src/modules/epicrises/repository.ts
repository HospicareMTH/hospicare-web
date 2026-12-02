import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  gte,
  inArray,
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
  createdByUserId: string | null;
  createdAt: Date;
  editableUntil: Date;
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
  createdByUserId: epicrises.createdByUserId,
  createdAt: epicrises.createdAt,
  editableUntil: epicrises.editableUntil,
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

const RECORD_COLUMNS = { ...getTableColumns(epicrises), status: STATUS_SQL };

export async function findEpicrisisRecord(
  epicrisisId: string,
): Promise<EpicrisisRecord | null> {
  const [record] = await getDatabase()
    .select(RECORD_COLUMNS)
    .from(epicrises)
    .where(eq(epicrises.id, epicrisisId));
  return record ?? null;
}

export function listEpicrisisRecordsOfGuestOldestFirst(
  guestId: string,
): Promise<EpicrisisRecord[]> {
  return getDatabase()
    .select(RECORD_COLUMNS)
    .from(epicrises)
    .where(eq(epicrises.guestId, guestId))
    .orderBy(asc(epicrises.createdAt), asc(epicrises.id));
}

export async function lockEpicrisisRecord(
  transaction: DatabaseTransaction,
  epicrisisId: string,
): Promise<typeof epicrises.$inferSelect | null> {
  const [record] = await transaction
    .select()
    .from(epicrises)
    .where(eq(epicrises.id, epicrisisId))
    .for("update");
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

export type SedationOptions = {
  medications: SelectedOption[];
  reasons: SelectedOption[];
};

type EpicrisisDatabase = DatabaseTransaction | ReturnType<typeof getDatabase>;

export async function findSedationOptions(
  epicrisisId: string,
  database: EpicrisisDatabase = getDatabase(),
): Promise<SedationOptions> {
  const medications = await database
    .select({
      optionId: epicrisisSedationMedications.optionId,
      optionLabel: epicrisisSedationMedications.optionLabel,
    })
    .from(epicrisisSedationMedications)
    .where(eq(epicrisisSedationMedications.epicrisisId, epicrisisId));
  const reasons = await database
    .select({
      optionId: epicrisisSedationReasons.optionId,
      optionLabel: epicrisisSedationReasons.optionLabel,
    })
    .from(epicrisisSedationReasons)
    .where(eq(epicrisisSedationReasons.epicrisisId, epicrisisId));
  return { medications, reasons };
}

export async function updateEpicrisisRecord(
  transaction: DatabaseTransaction,
  epicrisisId: string,
  changes: Partial<NewEpicrisisRecord>,
): Promise<void> {
  await transaction
    .update(epicrises)
    .set(changes)
    .where(eq(epicrises.id, epicrisisId));
}

export async function removeSedationSelections(
  transaction: DatabaseTransaction,
  epicrisisId: string,
  {
    medicationOptionIds,
    reasonOptionIds,
  }: { medicationOptionIds: string[]; reasonOptionIds: string[] },
): Promise<void> {
  if (medicationOptionIds.length > 0) {
    await transaction
      .delete(epicrisisSedationMedications)
      .where(
        and(
          eq(epicrisisSedationMedications.epicrisisId, epicrisisId),
          inArray(epicrisisSedationMedications.optionId, medicationOptionIds),
        ),
      );
  }
  if (reasonOptionIds.length > 0) {
    await transaction
      .delete(epicrisisSedationReasons)
      .where(
        and(
          eq(epicrisisSedationReasons.epicrisisId, epicrisisId),
          inArray(epicrisisSedationReasons.optionId, reasonOptionIds),
        ),
      );
  }
}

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

export type EpicrisisReportCounts = {
  activeCount: number;
  issuedSinceCount: number;
  annulledCount: number;
};

// 7.2: las activas incluyen las firmes; las emitidas cuentan también las que después se anularon.
export async function countEpicrisesForReport(
  windowStart: Date,
): Promise<EpicrisisReportCounts> {
  const [counts] = await getDatabase()
    .select({
      activeCount: count(
        sql`case when ${epicrises.annulledAt} is null then 1 end`,
      ),
      issuedSinceCount: count(
        sql`case when ${gte(epicrises.createdAt, windowStart)} then 1 end`,
      ),
      annulledCount: count(epicrises.annulledAt),
    })
    .from(epicrises);
  return {
    activeCount: counts?.activeCount ?? 0,
    issuedSinceCount: counts?.issuedSinceCount ?? 0,
    annulledCount: counts?.annulledCount ?? 0,
  };
}
