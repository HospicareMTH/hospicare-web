import { findUserNames, type UserAccess } from "@/modules/access";
import { recordListExport } from "@/modules/audit";
import {
  findActiveInterviewIdsWithDni,
  lockInterviewToAccept,
} from "@/modules/admissions";
import {
  type CatalogFieldData,
  type CatalogKey,
  listSelectableCatalogOptions,
  loadCatalogField,
  validateCatalogSelection,
} from "@/modules/catalogs";
import { assignNextClinicalRecordNumber } from "@/modules/settings";
import {
  type DatabaseTransaction,
  getDatabase,
  runInTransactionAs,
} from "@/platform/database/client";
import { countDaysBetween, getBusinessDate } from "@/platform/dates";
import { formatDni, removeDniSeparators } from "@/platform/dni";
import {
  formatListSort,
  type ListPage,
  normalizeForSearch,
  readInBatches,
  resolvePageWindow,
} from "@/platform/list-query";
import {
  type ActionResult,
  type FailedActionResult,
  type OperationResult,
  type RejectedOperation,
  reject,
  SUCCESS,
} from "@/platform/operation-result";
import type { PrintField, PrintSection } from "@/platform/print-document";
import {
  type RenderedSpreadsheet,
  renderSpreadsheet,
  type SpreadsheetColumn,
} from "@/platform/spreadsheet";

import {
  buildGuestHospitalizationItems,
  buildGuestPersonalItems,
  buildGuestRecordItems,
  GUEST_DETAIL_SECTION_LABELS,
} from "./guest-items";
import {
  annulGuestRecord,
  countGuestRecords,
  countGuestsForReport,
  findActiveGuestOfInterview,
  findGuestRecord,
  findLatestAnnulledGuestOfInterview,
  type GuestListRecord,
  type GuestRecord,
  type GuestReportCounts,
  type GuestSearch,
  hasActiveGuestWithDni,
  insertGuest,
  listActiveGuestRecordIds,
  listAllInterviewIdsWithActiveGuest,
  listGuestInCareRecords,
  listGuestRecords,
  listInterviewIdsWithActiveGuest,
  listInterviewIdsWithClosedGuestRecord,
  listOpenGuestRecords,
  listUsedHealthInsuranceOptionIds,
  lockGuestRecord,
  lockOpenGuestsOfInterview,
  saveGuestActiveEpicrisis,
  updateGuestRecord,
} from "./repository";
import {
  GUEST_ORIGIN_LABELS,
  type GuestDetails,
  type GuestDetailsInput,
  type GuestField,
  guestIdSchema,
  type GuestListQuery,
} from "./schemas";
import type { GuestOrigin } from "./tables";

export type GuestCatalogFields = Record<
  "healthInsurance" | "hospitalizationReason" | "uncontrolledSymptom",
  CatalogFieldData
>;

type SavedSelections = Pick<
  GuestDetails,
  | "healthInsuranceOptionId"
  | "hospitalizationReasonOptionIds"
  | "uncontrolledSymptomOptionIds"
>;

const NO_SAVED_SELECTIONS: SavedSelections = {
  healthInsuranceOptionId: null,
  hospitalizationReasonOptionIds: [],
  uncontrolledSymptomOptionIds: [],
};

export async function loadGuestCatalogFields(
  access: UserAccess,
  saved: SavedSelections = NO_SAVED_SELECTIONS,
): Promise<GuestCatalogFields> {
  const [healthInsurance, hospitalizationReason, uncontrolledSymptom] =
    await Promise.all([
      loadCatalogField(
        access,
        "health_insurance",
        saved.healthInsuranceOptionId ? [saved.healthInsuranceOptionId] : [],
      ),
      loadCatalogField(
        access,
        "hospitalization_reason",
        saved.hospitalizationReasonOptionIds,
      ),
      loadCatalogField(
        access,
        "uncontrolled_symptom",
        saved.uncontrolledSymptomOptionIds,
      ),
    ]);
  return { healthInsurance, hospitalizationReason, uncontrolledSymptom };
}

type CatalogSelectionCheck = {
  field: GuestField;
  catalog: CatalogKey;
  selectedIds: string[];
};

function listCatalogSelectionChecks(
  details: SavedSelections,
): CatalogSelectionCheck[] {
  return [
    {
      field: "healthInsuranceOptionId",
      catalog: "health_insurance",
      selectedIds: details.healthInsuranceOptionId
        ? [details.healthInsuranceOptionId]
        : [],
    },
    {
      field: "hospitalizationReasonOptionIds",
      catalog: "hospitalization_reason",
      selectedIds: details.hospitalizationReasonOptionIds,
    },
    {
      field: "uncontrolledSymptomOptionIds",
      catalog: "uncontrolled_symptom",
      selectedIds: details.uncontrolledSymptomOptionIds,
    },
  ];
}

async function findSelectionErrors(
  transaction: DatabaseTransaction,
  details: GuestDetails,
  saved: SavedSelections,
): Promise<Partial<Record<GuestField, string[]>>> {
  const fieldErrors: Partial<Record<GuestField, string[]>> = {};
  const savedChecks = listCatalogSelectionChecks(saved);
  // Una transacción usa una sola conexión: las consultas van una detrás de otra.
  for (const [index, check] of listCatalogSelectionChecks(details).entries()) {
    const result = await validateCatalogSelection(
      transaction,
      check.catalog,
      check.selectedIds,
      savedChecks[index]?.selectedIds ?? [],
    );
    if (result.status === "rejected") {
      fieldErrors[check.field] = [result.message];
    }
  }
  return fieldErrors;
}

export type CreateGuestResult =
  | { status: "success"; guestId: string; clinicalRecordNumber: number }
  | FailedActionResult;

export function createGuestManually(
  actorUserId: string,
  details: GuestDetails,
): Promise<CreateGuestResult> {
  return runInTransactionAs(actorUserId, async (transaction) => {
    const fieldErrors = await findSelectionErrors(
      transaction,
      details,
      NO_SAVED_SELECTIONS,
    );
    if (Object.keys(fieldErrors).length > 0) {
      return { status: "invalid", fieldErrors };
    }
    const clinicalRecordNumber =
      await assignNextClinicalRecordNumber(transaction);
    const guestId = await insertGuest(transaction, {
      details,
      clinicalRecordNumber,
      origin: "manual",
      admissionInterviewId: null,
      actorUserId,
    });
    return { status: "success", guestId, clinicalRecordNumber };
  });
}

export function isDniInActiveGuest(
  dni: string,
  excludedGuestId: string | null = null,
): Promise<boolean> {
  return hasActiveGuestWithDni(dni, excludedGuestId);
}

export const GUEST_REJECTION_MESSAGES = {
  notFound:
    "No encontramos este huésped. Volvé a Internaciones y buscalo de nuevo.",
  annulled: "Este huésped está anulado y ya no se puede modificar.",
  closedByEpicrisis:
    "El registro de este huésped está cerrado por una epicrisis activa: no se puede modificar.",
  alreadyAnnulled: "Este huésped ya estaba anulado.",
  changedMeanwhile:
    "Otra persona cambió este huésped mientras lo editabas, así que tus cambios no se guardaron. Actualizá la pantalla para ver la versión actual.",
} as const;

// RN-05: por qué un huésped ya no se puede modificar, o null si se puede.
export function findGuestLockMessage(guest: {
  isAnnulled: boolean;
  isClosed: boolean;
}): string | null {
  if (guest.isAnnulled) {
    return GUEST_REJECTION_MESSAGES.annulled;
  }
  if (guest.isClosed) {
    return GUEST_REJECTION_MESSAGES.closedByEpicrisis;
  }
  return null;
}

function toVersion(updatedAt: Date): string {
  return updatedAt.toISOString();
}

function toSavedSelections(record: GuestRecord): SavedSelections {
  return {
    healthInsuranceOptionId: record.healthInsuranceOptionId,
    hospitalizationReasonOptionIds: record.hospitalizationReasonOptionIds,
    uncontrolledSymptomOptionIds: record.uncontrolledSymptomOptionIds,
  };
}

function toDetailsInput(record: GuestRecord): GuestDetailsInput {
  return {
    hospitalizationDate: record.hospitalizationDate,
    firstName: record.firstName,
    lastName: record.lastName,
    birthDate: record.birthDate,
    dni: record.dni,
    address: record.address,
    healthInsuranceOptionId: record.healthInsuranceOptionId ?? "",
    healthInsuranceMemberNumber: record.healthInsuranceMemberNumber ?? "",
    hospitalizationReasonOptionIds: record.hospitalizationReasonOptionIds,
    otherHospitalizationReason: record.otherHospitalizationReason ?? "",
    uncontrolledSymptomOptionIds: record.uncontrolledSymptomOptionIds,
  };
}

export type GuestToEdit = {
  id: string;
  fullName: string;
  version: string;
  isAnnulled: boolean;
  isClosed: boolean;
  details: GuestDetailsInput;
  savedSelections: SavedSelections;
};

export async function findGuestToEdit(
  candidateId: string,
): Promise<GuestToEdit | null> {
  const parsedId = guestIdSchema.safeParse(candidateId);
  if (!parsedId.success) {
    return null;
  }
  const record = await findGuestRecord(parsedId.data);
  if (!record) {
    return null;
  }
  return {
    id: record.id,
    fullName: `${record.firstName} ${record.lastName}`,
    version: toVersion(record.updatedAt),
    isAnnulled: record.annulledAt !== null,
    isClosed: record.activeEpicrisisId !== null,
    details: toDetailsInput(record),
    savedSelections: toSavedSelections(record),
  };
}

export function updateGuest(
  actorUserId: string,
  guestId: string,
  expectedVersion: string,
  details: GuestDetails,
): Promise<ActionResult> {
  return runInTransactionAs(actorUserId, async (transaction) => {
    const saved = await lockGuestRecord(transaction, guestId);
    if (!saved) {
      return reject(GUEST_REJECTION_MESSAGES.notFound);
    }
    if (saved.annulledAt) {
      return reject(GUEST_REJECTION_MESSAGES.annulled);
    }
    if (saved.activeEpicrisisId) {
      return reject(GUEST_REJECTION_MESSAGES.closedByEpicrisis);
    }
    if (toVersion(saved.updatedAt) !== expectedVersion) {
      return reject(GUEST_REJECTION_MESSAGES.changedMeanwhile);
    }
    const fieldErrors = await findSelectionErrors(transaction, details, saved);
    if (Object.keys(fieldErrors).length > 0) {
      return { status: "invalid", fieldErrors };
    }
    await updateGuestRecord(transaction, saved, details, actorUserId);
    return SUCCESS;
  });
}

export function annulGuest(
  actorUserId: string,
  guestId: string,
  reason: string,
): Promise<OperationResult> {
  return runInTransactionAs(actorUserId, async (transaction) => {
    const saved = await lockGuestRecord(transaction, guestId);
    if (!saved) {
      return reject(GUEST_REJECTION_MESSAGES.notFound);
    }
    if (saved.annulledAt) {
      return reject(GUEST_REJECTION_MESSAGES.alreadyAnnulled);
    }
    if (saved.activeEpicrisisId) {
      return reject(GUEST_REJECTION_MESSAGES.closedByEpicrisis);
    }
    await annulGuestRecord(transaction, guestId, reason, actorUserId);
    return SUCCESS;
  });
}

export type GuestSummary = {
  id: string;
  fullName: string;
  clinicalRecordNumber: number;
  isAnnulled: boolean;
  isClosed: boolean;
};

export async function findGuestSummary(
  candidateId: string,
): Promise<GuestSummary | null> {
  const parsedId = guestIdSchema.safeParse(candidateId);
  if (!parsedId.success) {
    return null;
  }
  const record = await findGuestRecord(parsedId.data);
  if (!record) {
    return null;
  }
  return {
    id: record.id,
    fullName: `${record.firstName} ${record.lastName}`,
    clinicalRecordNumber: record.clinicalRecordNumber,
    isAnnulled: record.annulledAt !== null,
    isClosed: record.activeEpicrisisId !== null,
  };
}

export type GuestOption = {
  id: string;
  fullName: string;
  dni: string;
  clinicalRecordNumber: number;
};

// RF-EPI-02: los huéspedes a los que se les puede emitir una epicrisis.
export async function listGuestsWithoutActiveEpicrisis(): Promise<
  GuestOption[]
> {
  const records = await listOpenGuestRecords();
  return records.map((record) => ({
    id: record.id,
    fullName: `${record.firstName} ${record.lastName}`,
    dni: record.dni,
    clinicalRecordNumber: record.clinicalRecordNumber,
  }));
}

export type GuestToClose = {
  id: string;
  clinicalRecordNumber: number;
  firstName: string;
  lastName: string;
  dni: string;
  birthDate: string;
  hospitalizationDate: string;
  healthInsuranceOptionId: string | null;
  admissionInterviewId: string | null;
  activeEpicrisisId: string | null;
  isAnnulled: boolean;
};

function toGuestToClose(record: GuestRecord): GuestToClose {
  return {
    id: record.id,
    clinicalRecordNumber: record.clinicalRecordNumber,
    firstName: record.firstName,
    lastName: record.lastName,
    dni: record.dni,
    birthDate: record.birthDate,
    hospitalizationDate: record.hospitalizationDate,
    healthInsuranceOptionId: record.healthInsuranceOptionId,
    admissionInterviewId: record.admissionInterviewId,
    activeEpicrisisId: record.activeEpicrisisId,
    isAnnulled: record.annulledAt !== null,
  };
}

export async function findGuestToClose(
  candidateId: string,
): Promise<GuestToClose | null> {
  const parsedId = guestIdSchema.safeParse(candidateId);
  if (!parsedId.success) {
    return null;
  }
  const record = await findGuestRecord(parsedId.data);
  return record ? toGuestToClose(record) : null;
}

// RF-EPI-02: bloquea al huésped para emitir su epicrisis; lo rechaza si no existe o está anulado.
export async function lockGuestToClose(
  transaction: DatabaseTransaction,
  guestId: string,
): Promise<GuestToClose | RejectedOperation> {
  const record = await lockGuestRecord(transaction, guestId);
  if (!record) {
    return reject(GUEST_REJECTION_MESSAGES.notFound);
  }
  if (record.annulledAt) {
    return reject(GUEST_REJECTION_MESSAGES.annulled);
  }
  return toGuestToClose(record);
}

// RN-05 y RN-06: la epicrisis activa cierra el registro; sin ella, se reabre.
export function saveGuestClosure(
  transaction: DatabaseTransaction,
  guestId: string,
  activeEpicrisisId: string | null,
): Promise<void> {
  return saveGuestActiveEpicrisis(transaction, guestId, activeEpicrisisId);
}

// Bloquea al huésped mientras se guarda un registro clínico suyo; lo rechaza si no existe, está anulado o cerrado (RN-05).
export async function lockGuestForClinicalChange(
  transaction: DatabaseTransaction,
  guestId: string,
): Promise<RejectedOperation | null> {
  const saved = await lockGuestRecord(transaction, guestId);
  if (!saved) {
    return reject(GUEST_REJECTION_MESSAGES.notFound);
  }
  if (saved.annulledAt) {
    return reject(GUEST_REJECTION_MESSAGES.annulled);
  }
  if (saved.activeEpicrisisId) {
    return reject(GUEST_REJECTION_MESSAGES.closedByEpicrisis);
  }
  return null;
}

export async function findPendingInterviewIdsWithDni(
  dni: string,
): Promise<string[]> {
  const interviewIds = await findActiveInterviewIdsWithDni(dni);
  const acceptedInterviewIds = new Set(
    await listInterviewIdsWithActiveGuest(interviewIds),
  );
  return interviewIds.filter((id) => !acceptedInterviewIds.has(id));
}

export const INTERVIEW_ACCEPTANCE_REJECTION_MESSAGES = {
  notFound:
    "No encontramos esta entrevista. Volvé a Admisiones y buscala de nuevo.",
  annulled: "Esta entrevista está anulada: no se puede aceptar.",
} as const;

export type AcceptInterviewResult =
  | {
      status: "success";
      guestId: string;
      clinicalRecordNumber: number;
      wasCreated: boolean;
    }
  | FailedActionResult;

export function acceptAdmissionInterview(
  actorUserId: string,
  interviewId: string,
): Promise<AcceptInterviewResult> {
  return runInTransactionAs(actorUserId, async (transaction) => {
    const interview = await lockInterviewToAccept(transaction, interviewId);
    if (!interview) {
      return reject(INTERVIEW_ACCEPTANCE_REJECTION_MESSAGES.notFound);
    }
    if (interview.isAnnulled) {
      return reject(INTERVIEW_ACCEPTANCE_REJECTION_MESSAGES.annulled);
    }
    const existingGuest = await findActiveGuestOfInterview(
      transaction,
      interviewId,
    );
    if (existingGuest) {
      return {
        status: "success",
        guestId: existingGuest.id,
        clinicalRecordNumber: existingGuest.clinicalRecordNumber,
        wasCreated: false,
      };
    }
    const clinicalRecordNumber =
      await assignNextClinicalRecordNumber(transaction);
    const guestId = await insertGuest(transaction, {
      details: {
        hospitalizationDate: getBusinessDate(new Date()),
        firstName: interview.firstName,
        lastName: interview.lastName,
        birthDate: interview.birthDate,
        dni: interview.dni,
        address: interview.address,
        healthInsuranceOptionId: interview.healthInsuranceOptionId,
        healthInsuranceMemberNumber: interview.healthInsuranceMemberNumber,
        hospitalizationReasonOptionIds: [],
        otherHospitalizationReason: null,
        uncontrolledSymptomOptionIds: [],
      },
      clinicalRecordNumber,
      origin: "admission",
      admissionInterviewId: interview.id,
      actorUserId,
    });
    return {
      status: "success",
      guestId,
      clinicalRecordNumber,
      wasCreated: true,
    };
  });
}

export type GuestView = {
  id: string;
  clinicalRecordNumber: number;
  fullName: string;
  firstName: string;
  lastName: string;
  birthDate: string;
  dni: string;
  address: string;
  healthInsuranceLabel: string | null;
  healthInsuranceMemberNumber: string | null;
  hospitalizationDate: string;
  hospitalizationReasonLabels: string[];
  otherHospitalizationReason: string | null;
  uncontrolledSymptomLabels: string[];
  origin: GuestOrigin;
  admissionInterviewId: string | null;
  isClosed: boolean;
  createdAt: Date;
  createdByName: string | null;
  updatedAt: Date;
  updatedByName: string | null;
  annulment: {
    annulledAt: Date;
    annulledByName: string | null;
    reason: string;
  } | null;
};

async function findOptionLabels(
  catalog: CatalogKey,
  savedOptionIds: string[],
): Promise<string[]> {
  if (savedOptionIds.length === 0) {
    return [];
  }
  const options = await listSelectableCatalogOptions(catalog, savedOptionIds);
  return options
    .filter((option) => savedOptionIds.includes(option.id))
    .map((option) => option.label);
}

function nameOf(
  namesById: ReadonlyMap<string, string>,
  userId: string | null,
): string | null {
  return userId ? (namesById.get(userId) ?? null) : null;
}

async function findGuestRecordById(
  candidateId: string,
): Promise<GuestRecord | null> {
  const parsedId = guestIdSchema.safeParse(candidateId);
  if (!parsedId.success) {
    return null;
  }
  return findGuestRecord(parsedId.data);
}

export async function findGuest(
  candidateId: string,
): Promise<GuestView | null> {
  const record = await findGuestRecordById(candidateId);
  return record ? toGuestView(record) : null;
}

export type GuestWithDetails = GuestView & {
  version: string;
  details: GuestDetailsInput;
  savedSelections: SavedSelections;
};

// RF-HUE-04: la ficha muestra la internación con el mismo formulario de alta y edición.
export async function findGuestWithDetails(
  candidateId: string,
): Promise<GuestWithDetails | null> {
  const record = await findGuestRecordById(candidateId);
  if (!record) {
    return null;
  }
  return {
    ...(await toGuestView(record)),
    version: toVersion(record.updatedAt),
    details: toDetailsInput(record),
    savedSelections: toSavedSelections(record),
  };
}

async function toGuestView(record: GuestRecord): Promise<GuestView> {
  const [
    healthInsuranceLabels,
    hospitalizationReasonLabels,
    uncontrolledSymptomLabels,
    userNames,
  ] = await Promise.all([
    findOptionLabels(
      "health_insurance",
      record.healthInsuranceOptionId ? [record.healthInsuranceOptionId] : [],
    ),
    findOptionLabels(
      "hospitalization_reason",
      record.hospitalizationReasonOptionIds,
    ),
    findOptionLabels(
      "uncontrolled_symptom",
      record.uncontrolledSymptomOptionIds,
    ),
    findUserNames(
      [
        record.createdByUserId,
        record.updatedByUserId,
        record.annulledByUserId,
      ].flatMap((userId) => (userId ? [userId] : [])),
    ),
  ]);

  return {
    id: record.id,
    clinicalRecordNumber: record.clinicalRecordNumber,
    fullName: `${record.firstName} ${record.lastName}`,
    firstName: record.firstName,
    lastName: record.lastName,
    birthDate: record.birthDate,
    dni: record.dni,
    address: record.address,
    healthInsuranceLabel: healthInsuranceLabels[0] ?? null,
    healthInsuranceMemberNumber: record.healthInsuranceMemberNumber,
    hospitalizationDate: record.hospitalizationDate,
    hospitalizationReasonLabels,
    otherHospitalizationReason: record.otherHospitalizationReason,
    uncontrolledSymptomLabels,
    origin: record.origin,
    admissionInterviewId: record.admissionInterviewId,
    isClosed: record.activeEpicrisisId !== null,
    createdAt: record.createdAt,
    createdByName: nameOf(userNames, record.createdByUserId),
    updatedAt: record.updatedAt,
    updatedByName: nameOf(userNames, record.updatedByUserId),
    annulment:
      record.annulledAt && record.annulmentReason
        ? {
            annulledAt: record.annulledAt,
            annulledByName: nameOf(userNames, record.annulledByUserId),
            reason: record.annulmentReason,
          }
        : null,
  };
}

export type InterviewGuest = {
  guestId: string;
  clinicalRecordNumber: number;
  acceptedAt: Date;
};

export async function findGuestOfInterview(
  interviewId: string,
): Promise<InterviewGuest | null> {
  const guest = await findActiveGuestOfInterview(getDatabase(), interviewId);
  return guest
    ? {
        guestId: guest.id,
        clinicalRecordNumber: guest.clinicalRecordNumber,
        acceptedAt: guest.createdAt,
      }
    : null;
}

export type AnnulledInterviewGuest = InterviewGuest & {
  annulledAt: Date;
};

export async function findAnnulledGuestOfInterview(
  interviewId: string,
): Promise<AnnulledInterviewGuest | null> {
  const guest = await findLatestAnnulledGuestOfInterview(interviewId);
  return guest
    ? {
        guestId: guest.id,
        clinicalRecordNumber: guest.clinicalRecordNumber,
        acceptedAt: guest.createdAt,
        annulledAt: guest.annulledAt,
      }
    : null;
}

export type GuestListItem = {
  id: string;
  clinicalRecordNumber: number;
  fullName: string;
  dni: string;
  hospitalizationDate: string;
  healthInsuranceLabel: string | null;
  healthInsuranceMemberNumber: string | null;
  origin: GuestOrigin;
  createdAt: Date;
  isClosed: boolean;
};

const DIGITS_ONLY_SEARCH = /^\d+$/;
const DNI_LIKE_SEARCH = /^[\d.\-\s]+$/;
const LARGEST_STORED_INTEGER = 2_147_483_647;

function toSearchTerm(search: string): string {
  return DNI_LIKE_SEARCH.test(search) ? removeDniSeparators(search) : search;
}

function toClinicalRecordNumber(search: string): number | null {
  if (!DIGITS_ONLY_SEARCH.test(search)) {
    return null;
  }
  const candidate = Number(search);
  return candidate <= LARGEST_STORED_INTEGER ? candidate : null;
}

function findMatchingOptionIds(
  options: readonly { id: string; label: string }[],
  search: string,
): string[] {
  const normalizedSearch = normalizeForSearch(search);
  return options
    .filter(({ label }) => normalizeForSearch(label).includes(normalizedSearch))
    .map(({ id }) => id);
}

type PreparedGuestSearch = {
  search: GuestSearch;
  toItem: (record: GuestListRecord) => GuestListItem;
};

async function prepareGuestSearch(
  query: GuestListQuery,
): Promise<PreparedGuestSearch> {
  const healthInsuranceOptions = await listSelectableCatalogOptions(
    "health_insurance",
    await listUsedHealthInsuranceOptionIds(),
  );
  const healthInsuranceLabels = new Map(
    healthInsuranceOptions.map(({ id, label }) => [id, label]),
  );
  return {
    search: {
      ...query,
      searchTerm: toSearchTerm(query.search),
      clinicalRecordNumber: toClinicalRecordNumber(query.search),
      matchingHealthInsuranceOptionIds: query.search
        ? findMatchingOptionIds(healthInsuranceOptions, query.search)
        : [],
    },
    toItem: (record) => ({
      id: record.id,
      clinicalRecordNumber: record.clinicalRecordNumber,
      fullName: `${record.firstName} ${record.lastName}`,
      dni: record.dni,
      hospitalizationDate: record.hospitalizationDate,
      healthInsuranceLabel: record.healthInsuranceOptionId
        ? (healthInsuranceLabels.get(record.healthInsuranceOptionId) ?? null)
        : null,
      healthInsuranceMemberNumber: record.healthInsuranceMemberNumber,
      origin: record.origin,
      createdAt: record.createdAt,
      isClosed: record.activeEpicrisisId !== null,
    }),
  };
}

export async function searchGuests(
  query: GuestListQuery,
): Promise<ListPage<GuestListItem>> {
  const { search, toItem } = await prepareGuestSearch(query);
  const totalCount = await countGuestRecords(search);
  const window = resolvePageWindow(totalCount, query.page, query.pageSize);
  const records = await listGuestRecords(search, {
    offset: window.offset,
    limit: query.pageSize,
  });

  return {
    items: records.map(toItem),
    totalCount,
    page: window.page,
    pageCount: window.pageCount,
    pageSize: query.pageSize,
  };
}

const GUEST_EXPORT_COLUMNS: SpreadsheetColumn<GuestListItem>[] = [
  {
    kind: "number",
    header: "N.° de historia clínica",
    width: 14,
    value: (guest) => guest.clinicalRecordNumber,
  },
  {
    kind: "text",
    header: "Huésped",
    width: 32,
    value: (guest) => guest.fullName,
  },
  {
    kind: "text",
    header: "DNI",
    width: 14,
    value: (guest) => formatDni(guest.dni),
  },
  {
    kind: "date",
    header: "Fecha de internación",
    width: 14,
    value: (guest) => guest.hospitalizationDate,
  },
  {
    kind: "text",
    header: "Obra social",
    width: 28,
    value: (guest) => guest.healthInsuranceLabel,
  },
  {
    kind: "text",
    header: "N.° de afiliado",
    width: 18,
    value: (guest) => guest.healthInsuranceMemberNumber,
  },
  {
    kind: "text",
    header: "Origen",
    width: 16,
    value: (guest) => GUEST_ORIGIN_LABELS[guest.origin],
  },
  {
    kind: "dateTime",
    header: "Fecha de carga",
    width: 18,
    value: (guest) => guest.createdAt,
  },
];

export const GUEST_LIST_EXPORTED_ACTION = "guest.list_exported";

// RF-HUE-01 y RF-TAB-02: todas las filas de la búsqueda; la exportación queda en el registro de actividad.
export async function exportGuests(
  actorUserId: string,
  query: GuestListQuery,
  client: { ipAddress: string | null; userAgent: string | null },
): Promise<RenderedSpreadsheet> {
  const { search, toItem } = await prepareGuestSearch(query);
  const spreadsheet = await renderSpreadsheet({
    sheetName: "Huéspedes",
    columns: GUEST_EXPORT_COLUMNS,
    batches: readInBatches(async (window) =>
      (await listGuestRecords(search, window)).map(toItem),
    ),
  });
  await recordListExport({
    action: GUEST_LIST_EXPORTED_ACTION,
    resource: "guest",
    actorUserId,
    ...client,
    details: {
      search: query.search,
      filters: { origin: query.origin },
      sort: formatListSort(query.sort),
      rowCount: spreadsheet.rowCount,
    },
  });
  return spreadsheet;
}

export type GuestsReport = GuestReportCounts;

export function getGuestsReport(): Promise<GuestsReport> {
  return countGuestsForReport();
}

export type GuestInCare = {
  id: string;
  fullName: string;
  clinicalRecordNumber: number;
  hospitalizationDate: string;
  daysInCare: number;
};

// 7.2: el día del ingreso es el día 1 de internación.
export async function listGuestsInCare(
  now: Date = new Date(),
): Promise<GuestInCare[]> {
  const today = getBusinessDate(now);
  const records = await listGuestInCareRecords();
  return records.map((record) => ({
    id: record.id,
    fullName: `${record.firstName} ${record.lastName}`,
    clinicalRecordNumber: record.clinicalRecordNumber,
    hospitalizationDate: record.hospitalizationDate,
    daysInCare: countDaysBetween(record.hospitalizationDate, today) + 1,
  }));
}

export function listAcceptedInterviewIds(): Promise<string[]> {
  return listAllInterviewIdsWithActiveGuest();
}

export function listActiveGuestIds(): Promise<string[]> {
  return listActiveGuestRecordIds();
}

// RF-ENT-04 y RF-ENT-05: las entrevistas cuyo huésped tiene una epicrisis activa.
export function listInterviewIdsWithClosedGuest(
  interviewIds: readonly string[],
): Promise<string[]> {
  return listInterviewIdsWithClosedGuestRecord(interviewIds);
}

// RN-05: como la regla de la entrevista, espera a una emisión en curso y lee el cierre ya guardado.
export async function lockInterviewGuestClosure(
  transaction: DatabaseTransaction,
  interviewId: string,
): Promise<boolean> {
  const openGuests = await lockOpenGuestsOfInterview(transaction, interviewId);
  return openGuests.some((guest) => guest.activeEpicrisisId !== null);
}

export type GuestPrint = {
  guest: GuestView;
  sections: PrintSection[];
  recordData: PrintField[];
};

// RF-DOC-02: la carpeta se imprime también con el huésped anulado o con epicrisis activa.
export async function findGuestPrint(
  guestId: string,
): Promise<GuestPrint | null> {
  const guest = await findGuest(guestId);
  if (!guest) {
    return null;
  }
  return {
    guest,
    sections: [
      {
        title: GUEST_DETAIL_SECTION_LABELS.personal,
        fields: buildGuestPersonalItems(guest),
      },
      {
        title: GUEST_DETAIL_SECTION_LABELS.hospitalization,
        fields: buildGuestHospitalizationItems(
          guest,
          GUEST_ORIGIN_LABELS[guest.origin],
        ),
      },
    ],
    recordData: buildGuestRecordItems(guest),
  };
}
