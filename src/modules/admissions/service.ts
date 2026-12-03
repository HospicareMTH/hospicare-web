import { findUserNames, type UserAccess } from "@/modules/access";
import { recordListExport } from "@/modules/audit";
import {
  canCreateCatalogEntries,
  type CatalogFieldData,
  type CatalogKey,
  findReligionOtherOptionId,
  HEALTHCARE_PROFESSIONALS_PICKER,
  listSelectableCatalogOptions,
  loadCatalogField,
  listSelectableHealthcareProfessionals,
  type SelectableCatalogEntry,
  validateCatalogSelection,
  validateHealthcareProfessionalSelection,
} from "@/modules/catalogs";
import {
  type DatabaseTransaction,
  runInTransactionAs,
} from "@/platform/database/client";
import { isClosedRecordViolation } from "@/platform/database/errors";
import {
  type DailyCount,
  getReportWindowStart,
  REPORT_WINDOW_DAYS,
  spreadOverReportWindow,
} from "@/platform/dates";
import { formatDni, removeDniSeparators } from "@/platform/dni";
import {
  formatListSort,
  type ListPage,
  readInBatches,
  resolvePageWindow,
} from "@/platform/list-query";
import {
  type FailedActionResult,
  type OperationResult,
  reject,
  type RejectedOperation,
  SUCCESS,
} from "@/platform/operation-result";
import type { PrintField, PrintSection } from "@/platform/print-document";
import {
  type RenderedSpreadsheet,
  renderSpreadsheet,
  type SpreadsheetColumn,
} from "@/platform/spreadsheet";

import {
  INTERVIEW_SECTION_IDS,
  INTERVIEW_SECTION_LABELS,
} from "./components/interview-sections";
import {
  buildInterviewRecordItems,
  buildInterviewSectionItems,
} from "./interview-items";
import {
  type AdmissionInterviewListRecord,
  type AdmissionInterviewRecord,
  type AdmissionInterviewSearch,
  annulAdmissionInterviewRecord,
  countAdmissionInterviewRecords,
  countActiveAdmissionInterviewsByBusinessDay,
  countAdmissionInterviewsForReport,
  findAdmissionInterviewRecord,
  hasActiveInterviewWithDni,
  insertAdmissionInterview,
  listActiveInterviewIdsWithDni,
  listAdmissionInterviewRecords,
  listPendingDecisionInterviewRecords,
  listUsedFilterIds,
  listActiveAdmissionInterviewIds,
  lockAdmissionInterviewAnnulment,
  lockAdmissionInterviewRecord,
  updateAdmissionInterviewRecord,
} from "./repository";
import {
  type AdmissionInterviewDetails,
  type AdmissionInterviewDetailsInput,
  type AdmissionInterviewField,
  admissionInterviewIdSchema,
  type AdmissionInterviewListQuery,
} from "./schemas";

export type CreateAdmissionInterviewResult =
  { status: "success"; interviewId: string } | FailedActionResult;

export type UpdateAdmissionInterviewResult =
  { status: "success" } | FailedActionResult;

export const ADMISSION_INTERVIEW_REJECTION_MESSAGES = {
  notFound:
    "No encontramos esta entrevista. Volvé a Admisiones y buscala de nuevo.",
  annulled: "Esta entrevista está anulada y ya no se puede modificar.",
  alreadyAnnulled: "Esta entrevista ya estaba anulada.",
  closedByEpicrisis:
    "El huésped de esta entrevista tiene una epicrisis activa: la entrevista no se puede modificar.",
  changedMeanwhile:
    "Otra persona cambió esta entrevista mientras la editabas, así que tus cambios no se guardaron. Actualizá la pantalla para ver la versión actual.",
} as const;

type CatalogSelectionSource = Pick<
  AdmissionInterviewDetails,
  | "healthInsuranceOptionId"
  | "informationAwarenessOptionId"
  | "religionOptionId"
  | "ecogScoreOptionId"
  | "intervieweeRelationshipOptionId"
  | "metastasisLocationOptionId"
  | "oncologicalTreatmentOptionId"
  | "surgeryOptionIds"
  | "primaryDoctorId"
>;

type FieldErrors = Partial<Record<AdmissionInterviewField, string[]>>;

type CatalogSelectionCheck = {
  field: AdmissionInterviewField;
  catalog: CatalogKey;
  selectedIds: string[];
};

const MISSING_RELIGION_DETAIL_MESSAGE = "Escribí cuál es la otra religión.";

function invalidFields(fieldErrors: FieldErrors): FailedActionResult {
  return { status: "invalid", fieldErrors };
}

function singleSelection(
  field: AdmissionInterviewField,
  catalog: CatalogKey,
  optionId: string | null,
): CatalogSelectionCheck {
  return { field, catalog, selectedIds: optionId ? [optionId] : [] };
}

function listCatalogSelectionChecks(
  details: CatalogSelectionSource,
): CatalogSelectionCheck[] {
  return [
    singleSelection(
      "healthInsuranceOptionId",
      "health_insurance",
      details.healthInsuranceOptionId,
    ),
    singleSelection(
      "informationAwarenessOptionId",
      "information_awareness",
      details.informationAwarenessOptionId,
    ),
    singleSelection("religionOptionId", "religion", details.religionOptionId),
    singleSelection(
      "ecogScoreOptionId",
      "ecog_score",
      details.ecogScoreOptionId,
    ),
    singleSelection(
      "intervieweeRelationshipOptionId",
      "relationship",
      details.intervieweeRelationshipOptionId,
    ),
    singleSelection(
      "metastasisLocationOptionId",
      "metastasis_location",
      details.metastasisLocationOptionId,
    ),
    singleSelection(
      "oncologicalTreatmentOptionId",
      "oncological_treatment",
      details.oncologicalTreatmentOptionId,
    ),
    {
      field: "surgeryOptionIds",
      catalog: "surgery",
      selectedIds: details.surgeryOptionIds,
    },
  ];
}

async function findSelectionErrors(
  transaction: DatabaseTransaction,
  details: AdmissionInterviewDetails,
  saved: CatalogSelectionSource | null,
): Promise<FieldErrors> {
  const checks = listCatalogSelectionChecks(details);
  const savedChecks = saved ? listCatalogSelectionChecks(saved) : [];
  const savedPrimaryDoctorIds = saved?.primaryDoctorId
    ? [saved.primaryDoctorId]
    : [];
  const [catalogResults, primaryDoctorResult] = await Promise.all([
    Promise.all(
      checks.map((check, index) =>
        validateCatalogSelection(
          transaction,
          check.catalog,
          check.selectedIds,
          savedChecks[index]?.selectedIds ?? [],
        ),
      ),
    ),
    validateHealthcareProfessionalSelection(
      transaction,
      details.primaryDoctorId ? [details.primaryDoctorId] : [],
      savedPrimaryDoctorIds,
    ),
  ]);
  const fieldErrors: FieldErrors = {};
  checks.forEach((check, index) => {
    const result = catalogResults[index];
    if (result?.status === "rejected") {
      fieldErrors[check.field] = [result.message];
    }
  });
  if (primaryDoctorResult.status === "rejected") {
    fieldErrors.primaryDoctorId = [primaryDoctorResult.message];
  }
  return fieldErrors;
}

async function resolveReligionDetail(
  details: AdmissionInterviewDetails,
): Promise<AdmissionInterviewDetails | FailedActionResult> {
  const religionOtherOptionId = await findReligionOtherOptionId();
  if (details.religionOptionId !== religionOtherOptionId) {
    return { ...details, religionDetail: null };
  }
  if (!details.religionDetail) {
    return invalidFields({ religionDetail: [MISSING_RELIGION_DETAIL_MESSAGE] });
  }
  return details;
}

export async function createAdmissionInterview(
  actorUserId: string,
  details: AdmissionInterviewDetails,
): Promise<CreateAdmissionInterviewResult> {
  const resolvedDetails = await resolveReligionDetail(details);
  if ("status" in resolvedDetails) {
    return resolvedDetails;
  }
  return runInTransactionAs(actorUserId, async (transaction) => {
    const fieldErrors = await findSelectionErrors(
      transaction,
      resolvedDetails,
      null,
    );
    if (Object.keys(fieldErrors).length > 0) {
      return invalidFields(fieldErrors);
    }
    const interviewId = await insertAdmissionInterview(
      transaction,
      resolvedDetails,
      actorUserId,
    );
    return { status: "success", interviewId };
  });
}

function toVersion(updatedAt: Date): string {
  return updatedAt.toISOString();
}

// RN-05: lo provee guests desde la ruta, porque admissions no puede usarlo.
export type FindInterviewIdsWithClosedGuest = (
  interviewIds: readonly string[],
) => Promise<string[]>;

// RN-05: la regla de drizzle/0031 rechaza el cambio si el huésped de la entrevista tiene una epicrisis activa.
async function rejectClosedInterviewChange<Result>(
  change: () => Promise<Result>,
): Promise<Result | RejectedOperation> {
  try {
    return await change();
  } catch (error) {
    if (isClosedRecordViolation(error)) {
      return reject(ADMISSION_INTERVIEW_REJECTION_MESSAGES.closedByEpicrisis);
    }
    throw error;
  }
}

export async function updateAdmissionInterview(
  actorUserId: string,
  interviewId: string,
  expectedVersion: string,
  details: AdmissionInterviewDetails,
): Promise<UpdateAdmissionInterviewResult> {
  const resolvedDetails = await resolveReligionDetail(details);
  if ("status" in resolvedDetails) {
    return resolvedDetails;
  }
  return rejectClosedInterviewChange(() =>
    runInTransactionAs(actorUserId, async (transaction) => {
      const saved = await lockAdmissionInterviewRecord(
        transaction,
        interviewId,
      );
      if (!saved) {
        return reject(ADMISSION_INTERVIEW_REJECTION_MESSAGES.notFound);
      }
      if (saved.annulledAt) {
        return reject(ADMISSION_INTERVIEW_REJECTION_MESSAGES.annulled);
      }
      if (toVersion(saved.updatedAt) !== expectedVersion) {
        return reject(ADMISSION_INTERVIEW_REJECTION_MESSAGES.changedMeanwhile);
      }
      const fieldErrors = await findSelectionErrors(
        transaction,
        resolvedDetails,
        saved,
      );
      if (Object.keys(fieldErrors).length > 0) {
        return invalidFields(fieldErrors);
      }
      await updateAdmissionInterviewRecord(
        transaction,
        interviewId,
        resolvedDetails,
        saved.surgeryOptionIds,
        actorUserId,
      );
      return { status: "success" };
    }),
  );
}

export async function annulAdmissionInterview(
  actorUserId: string,
  interviewId: string,
  reason: string,
): Promise<OperationResult> {
  return rejectClosedInterviewChange(() =>
    runInTransactionAs(actorUserId, async (transaction) => {
      const saved = await lockAdmissionInterviewRecord(
        transaction,
        interviewId,
      );
      if (!saved) {
        return reject(ADMISSION_INTERVIEW_REJECTION_MESSAGES.notFound);
      }
      if (saved.annulledAt) {
        return reject(ADMISSION_INTERVIEW_REJECTION_MESSAGES.alreadyAnnulled);
      }
      await annulAdmissionInterviewRecord(
        transaction,
        interviewId,
        reason,
        actorUserId,
      );
      return SUCCESS;
    }),
  );
}

export function isDniInActiveInterview(
  dni: string,
  excludedInterviewId: string | null,
): Promise<boolean> {
  return hasActiveInterviewWithDni(dni, excludedInterviewId);
}

export function findActiveInterviewIdsWithDni(dni: string): Promise<string[]> {
  return listActiveInterviewIdsWithDni(dni);
}

export type InterviewToAccept = {
  id: string;
  isAnnulled: boolean;
  firstName: string;
  lastName: string;
  birthDate: string;
  dni: string;
  address: string;
  healthInsuranceOptionId: string | null;
  healthInsuranceMemberNumber: string | null;
};

export async function lockInterviewToAccept(
  transaction: DatabaseTransaction,
  interviewId: string,
): Promise<InterviewToAccept | null> {
  const record = await lockAdmissionInterviewRecord(transaction, interviewId);
  if (!record) {
    return null;
  }
  return {
    id: record.id,
    isAnnulled: record.annulledAt !== null,
    firstName: record.guestFirstName,
    lastName: record.guestLastName,
    birthDate: record.guestBirthDate,
    dni: record.guestDni,
    address: record.guestAddress,
    healthInsuranceOptionId: record.healthInsuranceOptionId,
    healthInsuranceMemberNumber: record.healthInsuranceMemberNumber,
  };
}

export type InterviewForAttachment = { isAnnulled: boolean };

// RF-DAS-02: de estas entrevistas, las que no están anuladas.
export function filterActiveInterviewIds(
  interviewIds: readonly string[],
): Promise<string[]> {
  return listActiveAdmissionInterviewIds(interviewIds);
}

// RF-ADJ-04: la entrevista sigue igual mientras se registra o se elimina un adjunto suyo.
export async function lockInterviewForAttachment(
  transaction: DatabaseTransaction,
  interviewId: string,
): Promise<InterviewForAttachment | null> {
  const interview = await lockAdmissionInterviewAnnulment(
    transaction,
    interviewId,
  );
  if (!interview) {
    return null;
  }
  return { isAnnulled: interview.annulledAt !== null };
}

export type InterviewClinicalCondition = {
  isAnnulled: boolean;
  tumor: string | null;
  metastasisLocationOptionId: string | null;
  nonOncologicalDisease: string | null;
  opioid: string | null;
};

// RF-EPI-03: lo que la epicrisis precarga de la condición crónica de la entrevista.
export async function findInterviewClinicalCondition(
  interviewId: string,
): Promise<InterviewClinicalCondition | null> {
  const record = await findAdmissionInterviewRecord(interviewId);
  if (!record) {
    return null;
  }
  return {
    isAnnulled: record.annulledAt !== null,
    tumor: record.tumor,
    metastasisLocationOptionId: record.metastasisLocationOptionId,
    nonOncologicalDisease: record.nonOncologicalDisease,
    opioid: record.opioid,
  };
}

export type AdmissionInterviewView = {
  id: string;
  details: AdmissionInterviewDetailsInput;
  version: string;
  isAnnulled: boolean;
  createdAt: Date;
  createdByName: string | null;
  updatedAt: Date;
  updatedByName: string | null;
  annulment: AdmissionInterviewAnnulment | null;
};

export type AdmissionInterviewAnnulment = {
  annulledAt: Date;
  annulledByName: string | null;
  reason: string;
};

function toDetailsInput(
  record: AdmissionInterviewRecord,
): AdmissionInterviewDetailsInput {
  return {
    interviewDate: record.interviewDate,
    guestFirstName: record.guestFirstName,
    guestLastName: record.guestLastName,
    guestBirthDate: record.guestBirthDate,
    guestDni: record.guestDni,
    guestAddress: record.guestAddress,
    healthInsuranceOptionId: record.healthInsuranceOptionId ?? "",
    healthInsuranceMemberNumber: record.healthInsuranceMemberNumber ?? "",
    informationAwarenessOptionId: record.informationAwarenessOptionId,
    religionOptionId: record.religionOptionId,
    religionDetail: record.religionDetail ?? "",
    ecogScoreOptionId: record.ecogScoreOptionId,
    personalHistory: record.personalHistory ?? "",
    intervieweeFullName: record.intervieweeFullName,
    intervieweePhone: record.intervieweePhone ?? "",
    intervieweeRelationshipOptionId:
      record.intervieweeRelationshipOptionId ?? "",
    familyComposition: record.familyComposition ?? "",
    referredBy: record.referredBy ?? "",
    primaryDoctorId: record.primaryDoctorId ?? "",
    hasHomeCareDifficulties: record.hasHomeCareDifficulties,
    hasFuneralService: record.hasFuneralService,
    hasHomeCare: record.hasHomeCare,
    hasEmergencyService: record.hasEmergencyService,
    tumor: record.tumor ?? "",
    hasMetastasis: record.hasMetastasis,
    metastasisLocationOptionId: record.metastasisLocationOptionId ?? "",
    oncologicalTreatmentOptionId: record.oncologicalTreatmentOptionId,
    nonOncologicalDisease: record.nonOncologicalDisease ?? "",
    surgeryOptionIds: record.surgeryOptionIds,
    radiotherapy: record.radiotherapy ?? "",
    chemotherapy: record.chemotherapy ?? "",
    hemotherapy: record.hemotherapy ?? "",
    hasOpioidTreatment: record.hasOpioidTreatment,
    opioid: record.opioid ?? "",
    otherMedications: record.otherMedications ?? "",
    complementaryStudies: record.complementaryStudies ?? "",
  };
}

function nameOf(
  namesById: ReadonlyMap<string, string>,
  userId: string | null,
): string | null {
  return userId ? (namesById.get(userId) ?? null) : null;
}

export async function findAdmissionInterview(
  candidateId: string,
): Promise<AdmissionInterviewView | null> {
  const parsedId = admissionInterviewIdSchema.safeParse(candidateId);
  if (!parsedId.success) {
    return null;
  }
  const record = await findAdmissionInterviewRecord(parsedId.data);
  if (!record) {
    return null;
  }
  const userNames = await findUserNames(
    [
      record.createdByUserId,
      record.updatedByUserId,
      record.annulledByUserId,
    ].flatMap((userId) => (userId ? [userId] : [])),
  );
  return {
    id: record.id,
    details: toDetailsInput(record),
    version: toVersion(record.updatedAt),
    isAnnulled: record.annulledAt !== null,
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

export type AdmissionInterviewListItem = {
  id: string;
  interviewDate: string;
  guestFullName: string;
  guestDni: string;
  intervieweeFullName: string;
  relationshipLabel: string | null;
  primaryDoctorName: string | null;
  referredBy: string | null;
  createdAt: Date;
};

export type FilterOption = {
  value: string;
  label: string;
};

export type AdmissionInterviewList = {
  page: ListPage<AdmissionInterviewListItem>;
  relationshipOptions: FilterOption[];
  primaryDoctorOptions: FilterOption[];
};

const DNI_LIKE_SEARCH = /^[\d.\-\s]+$/;

function toSearchTerm(search: string): string {
  return DNI_LIKE_SEARCH.test(search) ? removeDniSeparators(search) : search;
}

function toFilterOptions(entries: SelectableCatalogEntry[]): FilterOption[] {
  return entries.map(({ id, label }) => ({ value: id, label }));
}

function labelOf(
  labelsById: ReadonlyMap<string, string>,
  entryId: string | null,
): string | null {
  return entryId ? (labelsById.get(entryId) ?? null) : null;
}

type InterviewFilterEntries = {
  relationshipEntries: SelectableCatalogEntry[];
  primaryDoctorEntries: SelectableCatalogEntry[];
};

async function loadInterviewFilterEntries(): Promise<InterviewFilterEntries> {
  const usedFilterIds = await listUsedFilterIds();
  const [relationshipEntries, primaryDoctorEntries] = await Promise.all([
    listSelectableCatalogOptions(
      "relationship",
      usedFilterIds.relationshipOptionIds,
    ),
    listSelectableHealthcareProfessionals(usedFilterIds.primaryDoctorIds),
  ]);
  return { relationshipEntries, primaryDoctorEntries };
}

function buildInterviewListItemMapper({
  relationshipEntries,
  primaryDoctorEntries,
}: InterviewFilterEntries): (
  record: AdmissionInterviewListRecord,
) => AdmissionInterviewListItem {
  const relationshipLabels = new Map(
    relationshipEntries.map(({ id, label }) => [id, label]),
  );
  const primaryDoctorNames = new Map(
    primaryDoctorEntries.map(({ id, label }) => [id, label]),
  );
  return (record) => ({
    id: record.id,
    interviewDate: record.interviewDate,
    guestFullName: `${record.guestFirstName} ${record.guestLastName}`,
    guestDni: record.guestDni,
    intervieweeFullName: record.intervieweeFullName,
    relationshipLabel: labelOf(
      relationshipLabels,
      record.intervieweeRelationshipOptionId,
    ),
    primaryDoctorName: labelOf(primaryDoctorNames, record.primaryDoctorId),
    referredBy: record.referredBy,
    createdAt: record.createdAt,
  });
}

function toInterviewSearch(
  query: AdmissionInterviewListQuery,
): AdmissionInterviewSearch {
  return { ...query, searchTerm: toSearchTerm(query.search) };
}

export async function searchAdmissionInterviews(
  query: AdmissionInterviewListQuery,
): Promise<AdmissionInterviewList> {
  const search = toInterviewSearch(query);
  const [totalCount, filterEntries] = await Promise.all([
    countAdmissionInterviewRecords(search),
    loadInterviewFilterEntries(),
  ]);
  const window = resolvePageWindow(totalCount, query.page, query.pageSize);
  const records = await listAdmissionInterviewRecords(search, {
    offset: window.offset,
    limit: query.pageSize,
  });

  return {
    page: {
      items: records.map(buildInterviewListItemMapper(filterEntries)),
      totalCount,
      page: window.page,
      pageCount: window.pageCount,
      pageSize: query.pageSize,
    },
    relationshipOptions: toFilterOptions(filterEntries.relationshipEntries),
    primaryDoctorOptions: toFilterOptions(filterEntries.primaryDoctorEntries),
  };
}

const INTERVIEW_EXPORT_COLUMNS: SpreadsheetColumn<AdmissionInterviewListItem>[] =
  [
    {
      kind: "text",
      header: "Huésped",
      width: 32,
      value: (interview) => interview.guestFullName,
    },
    {
      kind: "text",
      header: "DNI",
      width: 14,
      value: (interview) => formatDni(interview.guestDni),
    },
    {
      kind: "date",
      header: "Fecha de entrevista",
      width: 14,
      value: (interview) => interview.interviewDate,
    },
    {
      kind: "text",
      header: "Entrevistado",
      width: 32,
      value: (interview) => interview.intervieweeFullName,
    },
    {
      kind: "text",
      header: "Vínculo",
      width: 18,
      value: (interview) => interview.relationshipLabel,
    },
    {
      kind: "text",
      header: "Médico de cabecera",
      width: 28,
      value: (interview) => interview.primaryDoctorName,
    },
    {
      kind: "text",
      header: "Derivado por",
      width: 28,
      value: (interview) => interview.referredBy,
    },
    {
      kind: "dateTime",
      header: "Fecha de carga",
      width: 18,
      value: (interview) => interview.createdAt,
    },
  ];

export const ADMISSION_INTERVIEW_LIST_EXPORTED_ACTION =
  "admission_interview.list_exported";

// RF-ENT-01 y RF-TAB-02: todas las filas de la búsqueda; la exportación queda en el registro de actividad.
export async function exportAdmissionInterviews(
  actorUserId: string,
  query: AdmissionInterviewListQuery,
  client: { ipAddress: string | null; userAgent: string | null },
): Promise<RenderedSpreadsheet> {
  const search = toInterviewSearch(query);
  const toItem = buildInterviewListItemMapper(
    await loadInterviewFilterEntries(),
  );
  const spreadsheet = await renderSpreadsheet({
    sheetName: "Entrevistas",
    columns: INTERVIEW_EXPORT_COLUMNS,
    batches: readInBatches(async (window) =>
      (await listAdmissionInterviewRecords(search, window)).map(toItem),
    ),
  });
  await recordListExport({
    action: ADMISSION_INTERVIEW_LIST_EXPORTED_ACTION,
    resource: "admission_interview",
    actorUserId,
    ...client,
    details: {
      search: query.search,
      filters: {
        relationshipOptionId: query.relationshipOptionId,
        primaryDoctorId: query.primaryDoctorId,
      },
      sort: formatListSort(query.sort),
      rowCount: spreadsheet.rowCount,
    },
  });
  return spreadsheet;
}

export type InterviewCatalogFields = Record<
  | "healthInsurance"
  | "informationAwareness"
  | "religion"
  | "ecogScore"
  | "relationship"
  | "primaryDoctor"
  | "metastasisLocation"
  | "oncologicalTreatment"
  | "surgery",
  CatalogFieldData
>;

export type InterviewFormOptions = {
  catalogFields: InterviewCatalogFields;
  religionOtherOptionId: string | null;
};

function toSavedIds(optionId: string | undefined): string[] {
  return optionId ? [optionId] : [];
}

async function loadPrimaryDoctorField(
  access: UserAccess,
  savedIds: string[],
): Promise<CatalogFieldData> {
  return {
    catalog: HEALTHCARE_PROFESSIONALS_PICKER,
    options: await listSelectableHealthcareProfessionals(savedIds),
    canCreate: canCreateCatalogEntries(access, HEALTHCARE_PROFESSIONALS_PICKER),
  };
}

export async function loadInterviewFormOptions(
  access: UserAccess,
  saved: AdmissionInterviewDetailsInput | null,
): Promise<InterviewFormOptions> {
  const [
    healthInsurance,
    informationAwareness,
    religion,
    ecogScore,
    relationship,
    primaryDoctor,
    metastasisLocation,
    oncologicalTreatment,
    surgery,
    religionOtherOptionId,
  ] = await Promise.all([
    loadCatalogField(
      access,
      "health_insurance",
      toSavedIds(saved?.healthInsuranceOptionId),
    ),
    loadCatalogField(
      access,
      "information_awareness",
      toSavedIds(saved?.informationAwarenessOptionId),
    ),
    loadCatalogField(access, "religion", toSavedIds(saved?.religionOptionId)),
    loadCatalogField(
      access,
      "ecog_score",
      toSavedIds(saved?.ecogScoreOptionId),
    ),
    loadCatalogField(
      access,
      "relationship",
      toSavedIds(saved?.intervieweeRelationshipOptionId),
    ),
    loadPrimaryDoctorField(access, toSavedIds(saved?.primaryDoctorId)),
    loadCatalogField(
      access,
      "metastasis_location",
      toSavedIds(saved?.metastasisLocationOptionId),
    ),
    loadCatalogField(
      access,
      "oncological_treatment",
      toSavedIds(saved?.oncologicalTreatmentOptionId),
    ),
    loadCatalogField(access, "surgery", saved?.surgeryOptionIds ?? []),
    findReligionOtherOptionId(),
  ]);
  return {
    catalogFields: {
      healthInsurance,
      informationAwareness,
      religion,
      ecogScore,
      relationship,
      primaryDoctor,
      metastasisLocation,
      oncologicalTreatment,
      surgery,
    },
    religionOtherOptionId,
  };
}

export type PendingDecisionInterview = {
  id: string;
  guestFullName: string;
  interviewDate: string;
};

export async function listPendingDecisionInterviews(
  acceptedInterviewIds: readonly string[],
): Promise<PendingDecisionInterview[]> {
  const records =
    await listPendingDecisionInterviewRecords(acceptedInterviewIds);
  return records.map((record) => ({
    id: record.id,
    guestFullName: `${record.guestFirstName} ${record.guestLastName}`,
    interviewDate: record.interviewDate,
  }));
}

// 7.2: las entrevistas registradas cada día de la ventana, sin anuladas.
export async function countRecentAdmissionInterviewsByDay(
  now: Date = new Date(),
): Promise<DailyCount[]> {
  const counts = await countActiveAdmissionInterviewsByBusinessDay(
    getReportWindowStart(now),
  );
  return spreadOverReportWindow(now, counts);
}

export type AdmissionsReport = {
  windowDays: number;
  createdInWindowCount: number;
  activeCount: number;
  acceptedCount: number;
  pendingDecisionCount: number;
  withHealthInsuranceCount: number;
};

export async function getAdmissionsReport(
  acceptedInterviewIds: readonly string[],
  now: Date = new Date(),
): Promise<AdmissionsReport> {
  const counts = await countAdmissionInterviewsForReport(
    getReportWindowStart(now),
    acceptedInterviewIds,
  );
  return {
    windowDays: REPORT_WINDOW_DAYS,
    createdInWindowCount: counts.createdSinceCount,
    activeCount: counts.activeCount,
    acceptedCount: counts.acceptedCount,
    pendingDecisionCount: counts.activeCount - counts.acceptedCount,
    withHealthInsuranceCount: counts.withHealthInsuranceCount,
  };
}

export type AdmissionInterviewPrint = {
  sections: PrintSection[];
  recordData: PrintField[];
  annulment: AdmissionInterviewAnnulment | null;
};

// RF-DOC-03 y R-21: la carpeta imprime la entrevista aunque esté anulada.
export async function findAdmissionInterviewPrint(
  access: UserAccess,
  interviewId: string,
): Promise<AdmissionInterviewPrint | null> {
  const interview = await findAdmissionInterview(interviewId);
  if (!interview) {
    return null;
  }
  const formOptions = await loadInterviewFormOptions(access, interview.details);
  const sectionItems = buildInterviewSectionItems(
    interview.details,
    formOptions,
  );
  return {
    sections: INTERVIEW_SECTION_IDS.map((sectionId) => ({
      title: INTERVIEW_SECTION_LABELS[sectionId],
      fields: sectionItems[sectionId],
    })),
    recordData: buildInterviewRecordItems(interview),
    annulment: interview.annulment,
  };
}
