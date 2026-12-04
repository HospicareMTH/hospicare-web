import {
  findSigner,
  findUserNames,
  hasPermission,
  type UserAccess,
} from "@/modules/access";
import {
  findInterviewClinicalCondition,
  type InterviewClinicalCondition,
} from "@/modules/admissions";
import {
  type CatalogFieldData,
  type CatalogKey,
  findActiveProfessionalLicenseNumber,
  findSedationReasonOtherOptionId,
  listSelectableCatalogOptions,
  loadCatalogField,
  validateCatalogSelection,
} from "@/modules/catalogs";
import { recordDocumentAccess, recordListExport } from "@/modules/audit";
import {
  findGuestSummary,
  findGuestToClose,
  type GuestToClose,
  lockGuestToClose,
  saveGuestClosure,
} from "@/modules/guests";
import {
  computeEditableUntil,
  describeEditWindow,
  type EditWindow,
  getEpicrisisEditWindow,
} from "@/modules/settings";
import {
  type DatabaseTransaction,
  runInTransactionAs,
} from "@/platform/database/client";
import {
  computeAgeOn,
  countDaysBetween,
  formatDate,
  getBusinessDate,
  getReportWindowStart,
  REPORT_WINDOW_DAYS,
} from "@/platform/dates";
import { formatDni, toDniSearchTerm } from "@/platform/dni";
import {
  formatListSort,
  type ListPage,
  readInBatches,
  resolvePageWindow,
} from "@/platform/list-query";
import {
  type ActionResult,
  type FailedActionResult,
  type OperationResult,
  reject,
  SUCCESS,
} from "@/platform/operation-result";
import {
  type RenderedSpreadsheet,
  renderSpreadsheet,
  type SpreadsheetColumn,
} from "@/platform/spreadsheet";

import {
  countEpicrisesForReport,
  countEpicrisisRecords,
  type EpicrisisListRecord,
  type EpicrisisRecord,
  type EpicrisisSearch,
  findActiveEpicrisisOfGuest,
  findEpicrisisRecord,
  findSedationOptions,
  findSedationSelections,
  insertEpicrisisRecord,
  insertSedationSelections,
  listEpicrisisRecords,
  listEpicrisisRecordsOfGuestOldestFirst,
  lockEpicrisisRecord,
  removeSedationSelections,
  type SedationOptions,
  type SedationSelections,
  type SelectedOption,
  updateEpicrisisRecord,
} from "./repository";
import {
  buildEpicrisisPdfContent,
  type EpicrisisPdfContent,
} from "./pdf/epicrisis-pdf";
import {
  EPICRISIS_DEPENDENT_FIELD_MESSAGES,
  EPICRISIS_REASON_LABELS,
  EPICRISIS_STATUS_LABELS,
  type EpicrisisDetails,
  type EpicrisisField,
  type EpicrisisInput,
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
  createdByUserId: string | null;
  issuedAt: Date;
  editableUntil: Date;
  status: EpicrisisStatus;
};

function toEpicrisisSearch(query: EpicrisisListQuery): EpicrisisSearch {
  return { ...query, searchTerm: toDniSearchTerm(query.search) };
}

function toEpicrisisListItem(record: EpicrisisListRecord): EpicrisisListItem {
  return {
    id: record.id,
    guestFullName: `${record.guestFirstName} ${record.guestLastName}`,
    guestDni: record.guestDni,
    reason: record.reason,
    careEndDate: record.careEndDate,
    healthInsuranceLabel: record.healthInsuranceLabel,
    issuerName: record.issuerName,
    createdByUserId: record.createdByUserId,
    issuedAt: record.createdAt,
    editableUntil: record.editableUntil,
    status: record.status,
  };
}

export async function searchEpicrises(
  query: EpicrisisListQuery,
): Promise<ListPage<EpicrisisListItem>> {
  const search = toEpicrisisSearch(query);
  const totalCount = await countEpicrisisRecords(search);
  const window = resolvePageWindow(totalCount, query.page, query.pageSize);
  const records = await listEpicrisisRecords(search, {
    offset: window.offset,
    limit: query.pageSize,
  });

  return {
    items: records.map(toEpicrisisListItem),
    totalCount,
    page: window.page,
    pageCount: window.pageCount,
    pageSize: query.pageSize,
  };
}

const EPICRISIS_EXPORT_COLUMNS: SpreadsheetColumn<EpicrisisListItem>[] = [
  {
    kind: "text",
    header: "Huésped",
    width: 32,
    value: (epicrisis) => epicrisis.guestFullName,
  },
  {
    kind: "text",
    header: "DNI",
    width: 14,
    value: (epicrisis) => formatDni(epicrisis.guestDni),
  },
  {
    kind: "text",
    header: "Motivo",
    width: 16,
    value: (epicrisis) => EPICRISIS_REASON_LABELS[epicrisis.reason],
  },
  {
    kind: "date",
    header: "Fin de atención",
    width: 14,
    value: (epicrisis) => epicrisis.careEndDate,
  },
  {
    kind: "text",
    header: "Obra social",
    width: 28,
    value: (epicrisis) => epicrisis.healthInsuranceLabel,
  },
  {
    kind: "dateTime",
    header: "Emitida",
    width: 18,
    value: (epicrisis) => epicrisis.issuedAt,
  },
  {
    kind: "text",
    header: "Emitida por",
    width: 28,
    value: (epicrisis) => epicrisis.issuerName,
  },
  {
    kind: "text",
    header: "Estado",
    width: 12,
    value: (epicrisis) => EPICRISIS_STATUS_LABELS[epicrisis.status],
  },
];

export const EPICRISIS_LIST_EXPORTED_ACTION = "epicrisis.list_exported";

// RF-EPI-01 y RF-TAB-02: todas las filas de la búsqueda; la exportación queda en el registro de actividad.
export async function exportEpicrises(
  actorUserId: string,
  query: EpicrisisListQuery,
  client: { ipAddress: string | null; userAgent: string | null },
): Promise<RenderedSpreadsheet> {
  const search = toEpicrisisSearch(query);
  const spreadsheet = await renderSpreadsheet({
    sheetName: "Epicrisis",
    columns: EPICRISIS_EXPORT_COLUMNS,
    batches: readInBatches(async (window) =>
      (await listEpicrisisRecords(search, window)).map(toEpicrisisListItem),
    ),
  });
  await recordListExport({
    action: EPICRISIS_LIST_EXPORTED_ACTION,
    resource: "epicrisis",
    actorUserId,
    ...client,
    details: {
      search: query.search,
      filters: { status: query.status },
      sort: formatListSort(query.sort),
      rowCount: spreadsheet.rowCount,
    },
  });
  return spreadsheet;
}

export const EPICRISIS_REJECTION_MESSAGES = {
  notFound:
    "No encontramos esta epicrisis. Volvé a Epicrisis y buscala de nuevo.",
  annulled: "Esta epicrisis está anulada y ya no se puede modificar.",
  outOfWindow: "Ya pasó el plazo para modificar esta epicrisis: quedó firme.",
  notIssuer:
    "Solo quien emitió esta epicrisis puede modificarla, porque se imprime con su firma.",
  changedMeanwhile:
    "Esta epicrisis cambió mientras la editabas, así que tus cambios no se guardaron. Actualizá la pantalla para ver la versión actual.",
} as const;

export type EpicrisisAnnulBlock = "annulled" | "outOfWindow";

export const EPICRISIS_ANNULMENT_REJECTION_MESSAGES: Record<
  EpicrisisAnnulBlock,
  string
> = {
  annulled: "Esta epicrisis ya estaba anulada.",
  outOfWindow: "Ya pasó el plazo para anular esta epicrisis: quedó firme.",
};

export type EpicrisisEditBlock = EpicrisisAnnulBlock | "notIssuer";

type EpicrisisWindowState = { isAnnulled: boolean; editableUntil: Date };

type EpicrisisEditState = EpicrisisWindowState & {
  createdByUserId: string | null;
};

// RF-EPI-09 y RN-07: activa y antes del límite.
function findAnnulBlock(
  epicrisis: EpicrisisWindowState,
  now: Date,
): EpicrisisAnnulBlock | null {
  if (epicrisis.isAnnulled) {
    return "annulled";
  }
  if (now.getTime() >= epicrisis.editableUntil.getTime()) {
    return "outOfWindow";
  }
  return null;
}

// RF-EPI-08: además, solo quien la emitió, porque se imprime con su firma.
function findEditBlock(
  epicrisis: EpicrisisEditState,
  editorUserId: string,
  now: Date,
): EpicrisisEditBlock | null {
  const annulBlock = findAnnulBlock(epicrisis, now);
  if (annulBlock) {
    return annulBlock;
  }
  if (epicrisis.createdByUserId !== editorUserId) {
    return "notIssuer";
  }
  return null;
}

type EpicrisisEditCandidate = {
  status: EpicrisisStatus;
  editableUntil: Date;
  createdByUserId: string | null;
};

// Por qué esta persona no puede editar la epicrisis, o null si puede.
export function findEpicrisisEditBlock(
  access: UserAccess,
  epicrisis: EpicrisisEditCandidate,
): EpicrisisEditBlock | "missingPermission" | null {
  if (!hasPermission(access, "epicrises.records.update")) {
    return "missingPermission";
  }
  return findEditBlock(
    { ...epicrisis, isAnnulled: epicrisis.status === "annulled" },
    access.userId,
    new Date(),
  );
}

// Por qué esta persona no puede anular la epicrisis, o null si puede.
export function findEpicrisisAnnulBlock(
  access: UserAccess,
  epicrisis: Pick<EpicrisisEditCandidate, "status" | "editableUntil">,
): EpicrisisAnnulBlock | "missingPermission" | null {
  if (!hasPermission(access, "epicrises.records.annul")) {
    return "missingPermission";
  }
  return findAnnulBlock(
    { ...epicrisis, isAnnulled: epicrisis.status === "annulled" },
    new Date(),
  );
}

function toVersion(updatedAt: Date): string {
  return updatedAt.toISOString();
}

type RecordEvent = { occurredAt: Date; actorName: string | null };

export type EpicrisisView = Omit<
  EpicrisisRecord,
  "updatedByUserId" | "annulledByUserId" | "annulledAt" | "annulmentReason"
> & {
  guestClinicalRecordNumber: number;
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

async function toEpicrisisView(
  record: EpicrisisRecord,
): Promise<EpicrisisView> {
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
  const [userNames, sedation, guest] = await Promise.all([
    findUserNames(actorIds),
    findSedationSelections(record.id),
    findGuestSummary(record.guestId),
  ]);
  if (!guest) {
    throw new Error("No existe el huésped de la epicrisis.");
  }
  const wasUpdated = record.updatedAt.getTime() !== record.createdAt.getTime();
  return {
    ...details,
    guestClinicalRecordNumber: guest.clinicalRecordNumber,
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

export async function findEpicrisis(
  candidateId: string,
): Promise<EpicrisisView | null> {
  const parsedId = epicrisisIdSchema.safeParse(candidateId);
  if (!parsedId.success) {
    return null;
  }
  const record = await findEpicrisisRecord(parsedId.data);
  return record ? toEpicrisisView(record) : null;
}

export type EpicrisisPrint = {
  id: string;
  isAnnulled: boolean;
  indexTitle: string;
  content: EpicrisisPdfContent;
};

function describeEpicrisisIndexTitle(epicrisis: EpicrisisView): string {
  const title = `Epicrisis emitida el ${formatDate(epicrisis.createdAt)}`;
  return epicrisis.annulment
    ? `${title} · ${EPICRISIS_STATUS_LABELS.annulled}`
    : title;
}

// RF-DOC-03: todas las epicrisis del huésped, también las anuladas, de la más antigua a la más reciente.
export async function listEpicrisisPrints(
  guestId: string,
): Promise<EpicrisisPrint[]> {
  const records = await listEpicrisisRecordsOfGuestOldestFirst(guestId);
  const views = await Promise.all(records.map(toEpicrisisView));
  return views.map((epicrisis) => ({
    id: epicrisis.id,
    isAnnulled: epicrisis.annulment !== null,
    indexTitle: describeEpicrisisIndexTitle(epicrisis),
    content: buildEpicrisisPdfContent(epicrisis),
  }));
}

export type AnnulledEpicrisisSummary = {
  id: string;
  issuedAt: Date;
  annulledAt: Date;
};

// RF-DOC-02: las epicrisis anuladas que se pueden sumar a la carpeta, de la más antigua a la más reciente.
export async function listAnnulledEpicrisisSummaries(
  guestId: string,
): Promise<AnnulledEpicrisisSummary[]> {
  const records = await listEpicrisisRecordsOfGuestOldestFirst(guestId);
  return records.flatMap(({ id, createdAt, annulledAt }) =>
    annulledAt ? [{ id, issuedAt: createdAt, annulledAt }] : [],
  );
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

export type EpicrisisCatalogFields = {
  healthInsurance: CatalogFieldData;
  sedationMedication: CatalogFieldData;
  sedationReason: CatalogFieldData;
};

export type EpicrisisGuestIdentity = {
  id: string;
  fullName: string;
  dni: string;
  birthDate: string;
};

export type EpicrisisFormData = {
  guest: EpicrisisGuestIdentity;
  initialEpicrisis: EpicrisisInput;
  catalogs: EpicrisisCatalogFields;
  sedationReasonOtherOptionId: string | null;
  today: string;
};

export type EpicrisisIssuanceForm = EpicrisisFormData & {
  editWindow: EditWindow;
  editWindowLabel: string;
};

export type EpicrisisEditForm = EpicrisisFormData & {
  epicrisisId: string;
  version: string;
};

export type EpicrisisViewForm = EpicrisisFormData & { version: string };

export type EpicrisisIssuanceStart =
  | { status: "form"; form: EpicrisisIssuanceForm }
  | { status: "existing"; epicrisisId: string }
  | { status: "unavailable" };

function toIdentity(guest: GuestToClose): EpicrisisGuestIdentity {
  return {
    id: guest.id,
    fullName: `${guest.firstName} ${guest.lastName}`,
    dni: guest.dni,
    birthDate: guest.birthDate,
  };
}

// R-21: una entrevista anulada pudo tener datos equivocados, así que no se precarga.
async function findUsableClinicalCondition(
  guest: GuestToClose,
): Promise<InterviewClinicalCondition | null> {
  if (!guest.admissionInterviewId) {
    return null;
  }
  const condition = await findInterviewClinicalCondition(
    guest.admissionInterviewId,
  );
  return condition && !condition.isAnnulled ? condition : null;
}

async function findOptionLabel(
  catalog: CatalogKey,
  optionId: string | null,
): Promise<string> {
  if (!optionId) {
    return "";
  }
  const options = await listSelectableCatalogOptions(catalog, [optionId]);
  return options.find((option) => option.id === optionId)?.label ?? "";
}

// RF-EPI-03: precarga de la entrevista y del huésped; el fin de atención es hoy.
async function buildPrefill(
  guest: GuestToClose,
  today: string,
): Promise<EpicrisisInput> {
  const condition = await findUsableClinicalCondition(guest);
  const opioid = condition?.opioid ?? null;
  return {
    reason: "",
    deathPlace: "",
    deathPlaceDetail: "",
    careStartDate: guest.hospitalizationDate,
    careEndDate: today,
    healthInsuranceOptionId: guest.healthInsuranceOptionId ?? "",
    oncologicalDisease: condition?.tumor ?? "",
    metastasis: await findOptionLabel(
      "metastasis_location",
      condition?.metastasisLocationOptionId ?? null,
    ),
    nonOncologicalDisease: condition?.nonOncologicalDisease ?? "",
    diagnosisAwareness: "",
    hasLostFollowUp: false,
    hasConsultation: false,
    specialist: "",
    hasMultifamilyMeetings: false,
    hasFamilyMeeting: false,
    coordinator: "",
    hasSpiritualAssistance: false,
    spiritualAssistant: "",
    hasPsychologicalAssistance: false,
    psychologicalAssistant: "",
    hasOpioidTreatment: opioid !== null,
    opioidType: opioid ?? "",
    opioidDemo: "",
    opioidRoute: "",
    hasMedicalEmergency: false,
    hasHomeNursing: false,
    hasFamilyCare: false,
    hasPermanentNursing: false,
    permanentNursingTime: "",
    hasOxygen: false,
    hasSecretionAspiration: false,
    hasOrthopedicBed: false,
    hasAirMattress: false,
    hydrationRoute: "",
    hasSedation: false,
    sedationMedicationOptionIds: [],
    sedationReasonOptionIds: [],
    sedationReasonOtherDetail: "",
    comment: "",
  };
}

export async function startEpicrisisIssuance(
  access: UserAccess,
  candidateGuestId: string,
): Promise<EpicrisisIssuanceStart> {
  const guest = await findGuestToClose(candidateGuestId);
  if (!guest || guest.isAnnulled) {
    return { status: "unavailable" };
  }
  // CA-13: con una epicrisis activa se abre esa en lugar de emitir otra.
  if (guest.activeEpicrisisId) {
    return { status: "existing", epicrisisId: guest.activeEpicrisisId };
  }
  const today = getBusinessDate(new Date());
  const savedHealthInsurance = guest.healthInsuranceOptionId
    ? [guest.healthInsuranceOptionId]
    : [];
  const [
    initialEpicrisis,
    healthInsurance,
    sedationMedication,
    sedationReason,
    sedationReasonOtherOptionId,
    editWindow,
  ] = await Promise.all([
    buildPrefill(guest, today),
    loadCatalogField(access, "health_insurance", savedHealthInsurance),
    loadCatalogField(access, "epicrisis_sedation_medication", []),
    loadCatalogField(access, "epicrisis_sedation_reason", []),
    findSedationReasonOtherOptionId(),
    getEpicrisisEditWindow(),
  ]);
  return {
    status: "form",
    form: {
      guest: toIdentity(guest),
      initialEpicrisis,
      catalogs: { healthInsurance, sedationMedication, sedationReason },
      sedationReasonOtherOptionId,
      editWindow,
      editWindowLabel: describeEditWindow(editWindow),
      today,
    },
  };
}

export type IssueEpicrisisResult =
  | { status: "success"; epicrisisId: string; wasIssued: boolean }
  | FailedActionResult;

type FieldErrors = Partial<Record<EpicrisisField, string[]>>;

type Signature = { issuerName: string; issuerLicenseNumber: string | null };

// RF-DOC-01: firma con el nombre de quien emite y la matrícula del profesional activo con su correo.
async function resolveSignature(
  actorUserId: string,
  actorName: string,
): Promise<Signature> {
  const signer = await findSigner(actorUserId);
  const issuerLicenseNumber = signer
    ? await findActiveProfessionalLicenseNumber(signer.email)
    : null;
  return { issuerName: actorName, issuerLicenseNumber };
}

async function listSelectedOptions(
  catalog: CatalogKey,
  selectedIds: readonly string[],
): Promise<SelectedOption[]> {
  if (selectedIds.length === 0) {
    return [];
  }
  const options = await listSelectableCatalogOptions(catalog, selectedIds);
  return selectedIds.flatMap((optionId) => {
    const option = options.find((candidate) => candidate.id === optionId);
    return option ? [{ optionId, optionLabel: option.label }] : [];
  });
}

type CatalogFieldName = Extract<
  EpicrisisField,
  | "healthInsuranceOptionId"
  | "sedationMedicationOptionIds"
  | "sedationReasonOptionIds"
>;

type SavedSelections = Record<CatalogFieldName, readonly string[]>;

const CATALOG_FIELDS: { field: CatalogFieldName; catalog: CatalogKey }[] = [
  { field: "healthInsuranceOptionId", catalog: "health_insurance" },
  {
    field: "sedationMedicationOptionIds",
    catalog: "epicrisis_sedation_medication",
  },
  { field: "sedationReasonOptionIds", catalog: "epicrisis_sedation_reason" },
];

function selectedIdsOf(
  details: EpicrisisDetails,
  field: CatalogFieldName,
): string[] {
  const value = details[field];
  if (value === null) {
    return [];
  }
  return typeof value === "string" ? [value] : value;
}

// RF-CAT-07: una opción inactiva solo se acepta si ya estaba guardada.
async function findSelectionErrors(
  transaction: DatabaseTransaction,
  details: EpicrisisDetails,
  savedSelections: SavedSelections,
  sedationReasonOtherOptionId: string | null,
): Promise<FieldErrors> {
  const fieldErrors: FieldErrors = {};
  // Una transacción usa una sola conexión: las consultas van una detrás de otra.
  for (const { field, catalog } of CATALOG_FIELDS) {
    const result = await validateCatalogSelection(
      transaction,
      catalog,
      selectedIdsOf(details, field),
      savedSelections[field],
    );
    if (result.status === "rejected") {
      fieldErrors[field] = [result.message];
    }
  }
  if (
    isOtherReasonSelected(details, sedationReasonOtherOptionId) &&
    !details.sedationReasonOtherDetail
  ) {
    fieldErrors.sedationReasonOtherDetail = [
      EPICRISIS_DEPENDENT_FIELD_MESSAGES.sedationReasonOtherDetail,
    ];
  }
  return fieldErrors;
}

function isOtherReasonSelected(
  details: EpicrisisDetails,
  sedationReasonOtherOptionId: string | null,
): boolean {
  return (
    sedationReasonOtherOptionId !== null &&
    details.sedationReasonOptionIds.includes(sedationReasonOtherOptionId)
  );
}

// RN-12 y RN-13: el detalle se pide solo con el motivo de sistema "Otro".
function normalizeOtherReasonDetail(
  details: EpicrisisDetails,
  sedationReasonOtherOptionId: string | null,
): EpicrisisDetails {
  return {
    ...details,
    sedationReasonOtherDetail: isOtherReasonSelected(
      details,
      sedationReasonOtherOptionId,
    )
      ? details.sedationReasonOtherDetail
      : null,
  };
}

// Una transacción usa una sola conexión: las etiquetas se buscan antes de abrirla.
function listSelectedCatalogOptions(
  healthInsuranceOptionId: string | null,
  medicationOptionIds: readonly string[],
  reasonOptionIds: readonly string[],
): Promise<[SelectedOption[], SelectedOption[], SelectedOption[]]> {
  return Promise.all([
    listSelectedOptions(
      "health_insurance",
      healthInsuranceOptionId ? [healthInsuranceOptionId] : [],
    ),
    listSelectedOptions("epicrisis_sedation_medication", medicationOptionIds),
    listSelectedOptions("epicrisis_sedation_reason", reasonOptionIds),
  ]);
}

export async function issueEpicrisis(
  actor: { userId: string; name: string },
  guestId: string,
  details: EpicrisisDetails,
): Promise<IssueEpicrisisResult> {
  const [signature, editWindow, sedationReasonOtherOptionId] =
    await Promise.all([
      resolveSignature(actor.userId, actor.name),
      getEpicrisisEditWindow(),
      findSedationReasonOtherOptionId(),
    ]);
  const normalizedDetails = normalizeOtherReasonDetail(
    details,
    sedationReasonOtherOptionId,
  );
  const { sedationMedicationOptionIds, sedationReasonOptionIds, ...columns } =
    normalizedDetails;
  const [healthInsurance, medications, reasons] =
    await listSelectedCatalogOptions(
      columns.healthInsuranceOptionId,
      sedationMedicationOptionIds,
      sedationReasonOptionIds,
    );

  return runInTransactionAs(actor.userId, async (transaction) => {
    const guest = await lockGuestToClose(transaction, guestId);
    if ("status" in guest) {
      return guest;
    }
    if (guest.activeEpicrisisId) {
      return {
        status: "success",
        epicrisisId: guest.activeEpicrisisId,
        wasIssued: false,
      };
    }
    const fieldErrors = await findSelectionErrors(
      transaction,
      normalizedDetails,
      {
        healthInsuranceOptionId: guest.healthInsuranceOptionId
          ? [guest.healthInsuranceOptionId]
          : [],
        sedationMedicationOptionIds: [],
        sedationReasonOptionIds: [],
      },
      sedationReasonOtherOptionId,
    );
    if (Object.keys(fieldErrors).length > 0) {
      return { status: "invalid", fieldErrors };
    }
    const issuedAt = new Date();
    const epicrisisId = await insertEpicrisisRecord(transaction, {
      ...columns,
      guestId: guest.id,
      guestFirstName: guest.firstName,
      guestLastName: guest.lastName,
      guestDni: guest.dni,
      guestBirthDate: guest.birthDate,
      guestAge: computeAgeOn(guest.birthDate, normalizedDetails.careEndDate),
      followUpDays: countDaysBetween(
        normalizedDetails.careStartDate,
        normalizedDetails.careEndDate,
      ),
      healthInsuranceLabel: healthInsurance[0]?.optionLabel ?? null,
      ...signature,
      createdByUserId: actor.userId,
      updatedByUserId: actor.userId,
      createdAt: issuedAt,
      updatedAt: issuedAt,
      editableUntil: computeEditableUntil(editWindow, issuedAt),
    });
    await insertSedationSelections(transaction, epicrisisId, {
      medications,
      reasons,
    });
    await saveGuestClosure(transaction, guest.id, epicrisisId);
    return { status: "success", epicrisisId, wasIssued: true };
  });
}

export type EpicrisisEditStart =
  | { status: "form"; form: EpicrisisEditForm }
  | { status: "locked"; epicrisisId: string; message: string };

function optionIdsOf(options: readonly SelectedOption[]): string[] {
  return options.map(({ optionId }) => optionId);
}

function toEpicrisisInput(
  record: EpicrisisRecord,
  sedation: SedationOptions,
): EpicrisisInput {
  return {
    reason: record.reason,
    deathPlace: record.deathPlace ?? "",
    deathPlaceDetail: record.deathPlaceDetail ?? "",
    careStartDate: record.careStartDate,
    careEndDate: record.careEndDate,
    healthInsuranceOptionId: record.healthInsuranceOptionId ?? "",
    oncologicalDisease: record.oncologicalDisease ?? "",
    metastasis: record.metastasis ?? "",
    nonOncologicalDisease: record.nonOncologicalDisease ?? "",
    diagnosisAwareness: record.diagnosisAwareness,
    hasLostFollowUp: record.hasLostFollowUp,
    hasConsultation: record.hasConsultation,
    specialist: record.specialist ?? "",
    hasMultifamilyMeetings: record.hasMultifamilyMeetings,
    hasFamilyMeeting: record.hasFamilyMeeting,
    coordinator: record.coordinator ?? "",
    hasSpiritualAssistance: record.hasSpiritualAssistance,
    spiritualAssistant: record.spiritualAssistant ?? "",
    hasPsychologicalAssistance: record.hasPsychologicalAssistance,
    psychologicalAssistant: record.psychologicalAssistant ?? "",
    hasOpioidTreatment: record.hasOpioidTreatment,
    opioidType: record.opioidType ?? "",
    opioidDemo: record.opioidDemo ?? "",
    opioidRoute: record.opioidRoute ?? "",
    hasMedicalEmergency: record.hasMedicalEmergency,
    hasHomeNursing: record.hasHomeNursing,
    hasFamilyCare: record.hasFamilyCare,
    hasPermanentNursing: record.hasPermanentNursing,
    permanentNursingTime: record.permanentNursingTime ?? "",
    hasOxygen: record.hasOxygen,
    hasSecretionAspiration: record.hasSecretionAspiration,
    hasOrthopedicBed: record.hasOrthopedicBed,
    hasAirMattress: record.hasAirMattress,
    hydrationRoute: record.hydrationRoute,
    hasSedation: record.hasSedation,
    sedationMedicationOptionIds: optionIdsOf(sedation.medications),
    sedationReasonOptionIds: optionIdsOf(sedation.reasons),
    sedationReasonOtherDetail: record.sedationReasonOtherDetail ?? "",
    comment: record.comment ?? "",
  };
}

export async function findEpicrisisToEdit(
  access: UserAccess,
  candidateId: string,
): Promise<EpicrisisEditStart | null> {
  const parsedId = epicrisisIdSchema.safeParse(candidateId);
  if (!parsedId.success) {
    return null;
  }
  const record = await findEpicrisisRecord(parsedId.data);
  if (!record) {
    return null;
  }
  const block = findEditBlock(
    { ...record, isAnnulled: record.annulledAt !== null },
    access.userId,
    new Date(),
  );
  if (block) {
    return {
      status: "locked",
      epicrisisId: record.id,
      message: EPICRISIS_REJECTION_MESSAGES[block],
    };
  }
  const sedation = await findSedationOptions(record.id);
  const [
    healthInsurance,
    sedationMedication,
    sedationReason,
    sedationReasonOtherOptionId,
  ] = await Promise.all([
    loadCatalogField(
      access,
      "health_insurance",
      record.healthInsuranceOptionId ? [record.healthInsuranceOptionId] : [],
    ),
    loadCatalogField(
      access,
      "epicrisis_sedation_medication",
      optionIdsOf(sedation.medications),
    ),
    loadCatalogField(
      access,
      "epicrisis_sedation_reason",
      optionIdsOf(sedation.reasons),
    ),
    findSedationReasonOtherOptionId(),
  ]);
  return {
    status: "form",
    form: {
      epicrisisId: record.id,
      version: toVersion(record.updatedAt),
      guest: toSavedIdentity(record),
      initialEpicrisis: toEpicrisisInput(record, sedation),
      catalogs: { healthInsurance, sedationMedication, sedationReason },
      sedationReasonOtherOptionId,
      today: getBusinessDate(new Date()),
    },
  };
}

// RF-EPI-04: la identidad es la copia guardada al emitir.
function toSavedIdentity(record: EpicrisisRecord): EpicrisisGuestIdentity {
  return {
    id: record.guestId,
    fullName: `${record.guestFirstName} ${record.guestLastName}`,
    dni: record.guestDni,
    birthDate: record.guestBirthDate,
  };
}

// 14.3: la vista muestra el texto guardado, como el PDF, aunque la opción se haya renombrado o desactivado.
function toSavedCatalogField(
  catalog: CatalogKey,
  options: readonly SelectedOption[],
): CatalogFieldData {
  return {
    catalog,
    options: options
      .map(({ optionId, optionLabel }) => ({
        id: optionId,
        label: optionLabel,
        isActive: true,
      }))
      .sort((first, second) => first.label.localeCompare(second.label, "es")),
    canCreate: false,
  };
}

function savedHealthInsuranceOf(record: EpicrisisRecord): SelectedOption[] {
  const { healthInsuranceOptionId, healthInsuranceLabel } = record;
  if (!healthInsuranceOptionId || !healthInsuranceLabel) {
    return [];
  }
  return [
    { optionId: healthInsuranceOptionId, optionLabel: healthInsuranceLabel },
  ];
}

export type EpicrisisToView = {
  epicrisis: EpicrisisView;
  form: EpicrisisViewForm;
};

export async function findEpicrisisToView(
  candidateId: string,
): Promise<EpicrisisToView | null> {
  const parsedId = epicrisisIdSchema.safeParse(candidateId);
  if (!parsedId.success) {
    return null;
  }
  const record = await findEpicrisisRecord(parsedId.data);
  if (!record) {
    return null;
  }
  const [epicrisis, sedation, sedationReasonOtherOptionId] = await Promise.all([
    toEpicrisisView(record),
    findSedationOptions(record.id),
    findSedationReasonOtherOptionId(),
  ]);
  return {
    epicrisis,
    form: {
      version: toVersion(record.updatedAt),
      guest: toSavedIdentity(record),
      initialEpicrisis: toEpicrisisInput(record, sedation),
      catalogs: {
        healthInsurance: toSavedCatalogField(
          "health_insurance",
          savedHealthInsuranceOf(record),
        ),
        sedationMedication: toSavedCatalogField(
          "epicrisis_sedation_medication",
          sedation.medications,
        ),
        sedationReason: toSavedCatalogField(
          "epicrisis_sedation_reason",
          sedation.reasons,
        ),
      },
      sedationReasonOtherOptionId,
      today: getBusinessDate(new Date()),
    },
  };
}

// 14.3: una opción que sigue elegida conserva la etiqueta guardada; solo las nuevas toman la actual.
function resolveHealthInsuranceLabel(
  saved: {
    healthInsuranceOptionId: string | null;
    healthInsuranceLabel: string | null;
  },
  selectedOptionId: string | null,
  currentOptions: readonly SelectedOption[],
): string | null {
  if (selectedOptionId === null) {
    return null;
  }
  if (selectedOptionId === saved.healthInsuranceOptionId) {
    return saved.healthInsuranceLabel;
  }
  return currentOptions[0]?.optionLabel ?? null;
}

function listAddedOptions(
  selected: readonly SelectedOption[],
  saved: readonly SelectedOption[],
): SelectedOption[] {
  const savedIds = new Set(optionIdsOf(saved));
  return selected.filter(({ optionId }) => !savedIds.has(optionId));
}

function listRemovedOptionIds(
  saved: readonly SelectedOption[],
  selectedIds: readonly string[],
): string[] {
  return optionIdsOf(saved).filter(
    (optionId) => !selectedIds.includes(optionId),
  );
}

export async function updateEpicrisis(
  actorUserId: string,
  epicrisisId: string,
  expectedVersion: string,
  details: EpicrisisDetails,
): Promise<ActionResult> {
  const sedationReasonOtherOptionId = await findSedationReasonOtherOptionId();
  const normalizedDetails = normalizeOtherReasonDetail(
    details,
    sedationReasonOtherOptionId,
  );
  const { sedationMedicationOptionIds, sedationReasonOptionIds, ...columns } =
    normalizedDetails;
  const [healthInsurance, medications, reasons] =
    await listSelectedCatalogOptions(
      columns.healthInsuranceOptionId,
      sedationMedicationOptionIds,
      sedationReasonOptionIds,
    );

  return runInTransactionAs(actorUserId, async (transaction) => {
    const saved = await lockEpicrisisRecord(transaction, epicrisisId);
    if (!saved) {
      return reject(EPICRISIS_REJECTION_MESSAGES.notFound);
    }
    const now = new Date();
    const block = findEditBlock(
      { ...saved, isAnnulled: saved.annulledAt !== null },
      actorUserId,
      now,
    );
    if (block) {
      return reject(EPICRISIS_REJECTION_MESSAGES[block]);
    }
    if (toVersion(saved.updatedAt) !== expectedVersion) {
      return reject(EPICRISIS_REJECTION_MESSAGES.changedMeanwhile);
    }
    const savedSedation = await findSedationOptions(epicrisisId, transaction);
    const fieldErrors = await findSelectionErrors(
      transaction,
      normalizedDetails,
      {
        healthInsuranceOptionId: saved.healthInsuranceOptionId
          ? [saved.healthInsuranceOptionId]
          : [],
        sedationMedicationOptionIds: optionIdsOf(savedSedation.medications),
        sedationReasonOptionIds: optionIdsOf(savedSedation.reasons),
      },
      sedationReasonOtherOptionId,
    );
    if (Object.keys(fieldErrors).length > 0) {
      return { status: "invalid", fieldErrors };
    }
    // RF-EPI-04, RF-EPI-05 y RN-09: identidad y firma no cambian; edad y días se recalculan.
    await updateEpicrisisRecord(transaction, epicrisisId, {
      ...columns,
      guestAge: computeAgeOn(saved.guestBirthDate, columns.careEndDate),
      followUpDays: countDaysBetween(
        columns.careStartDate,
        columns.careEndDate,
      ),
      healthInsuranceLabel: resolveHealthInsuranceLabel(
        saved,
        columns.healthInsuranceOptionId,
        healthInsurance,
      ),
      updatedByUserId: actorUserId,
      updatedAt: now,
    });
    await removeSedationSelections(transaction, epicrisisId, {
      medicationOptionIds: listRemovedOptionIds(
        savedSedation.medications,
        sedationMedicationOptionIds,
      ),
      reasonOptionIds: listRemovedOptionIds(
        savedSedation.reasons,
        sedationReasonOptionIds,
      ),
    });
    await insertSedationSelections(transaction, epicrisisId, {
      medications: listAddedOptions(medications, savedSedation.medications),
      reasons: listAddedOptions(reasons, savedSedation.reasons),
    });
    return SUCCESS;
  });
}

// RF-EPI-09, RN-06 y CA-16: cualquiera con el permiso; al anularla se reabre el registro del huésped.
export async function annulEpicrisis(
  actorUserId: string,
  epicrisisId: string,
  reason: string,
): Promise<OperationResult> {
  const record = await findEpicrisisRecord(epicrisisId);
  if (!record) {
    return reject(EPICRISIS_REJECTION_MESSAGES.notFound);
  }
  return runInTransactionAs(actorUserId, async (transaction) => {
    // Como al emitir: primero el huésped y después la epicrisis.
    const guest = await lockGuestToClose(transaction, record.guestId);
    if ("status" in guest) {
      return guest;
    }
    const saved = await lockEpicrisisRecord(transaction, epicrisisId);
    if (!saved) {
      return reject(EPICRISIS_REJECTION_MESSAGES.notFound);
    }
    const now = new Date();
    const block = findAnnulBlock(
      {
        isAnnulled: saved.annulledAt !== null,
        editableUntil: saved.editableUntil,
      },
      now,
    );
    if (block) {
      return reject(EPICRISIS_ANNULMENT_REJECTION_MESSAGES[block]);
    }
    await updateEpicrisisRecord(transaction, epicrisisId, {
      annulledAt: now,
      annulledByUserId: actorUserId,
      annulmentReason: reason,
    });
    if (guest.activeEpicrisisId === epicrisisId) {
      await saveGuestClosure(transaction, guest.id, null);
    }
    return SUCCESS;
  });
}

export const EPICRISIS_PRINTED_ACTION = "epicrisis.printed";

// RF-EPI-10 y R-10: cada impresión queda en el registro de actividad.
export function recordEpicrisisPrint(
  actorUserId: string,
  epicrisisId: string,
  client: { ipAddress: string | null; userAgent: string | null },
): Promise<void> {
  return recordDocumentAccess({
    action: EPICRISIS_PRINTED_ACTION,
    resource: "epicrisis",
    resourceId: epicrisisId,
    actorUserId,
    ...client,
  });
}

export type EpicrisesReport = {
  windowDays: number;
  activeCount: number;
  issuedInWindowCount: number;
  annulledCount: number;
};

// 7.2: una epicrisis activa siempre es de un huésped vigente, porque RN-05 impide anularlo.
export async function getEpicrisesReport(
  now: Date = new Date(),
): Promise<EpicrisesReport> {
  const counts = await countEpicrisesForReport(getReportWindowStart(now));
  return {
    windowDays: REPORT_WINDOW_DAYS,
    activeCount: counts.activeCount,
    issuedInWindowCount: counts.issuedSinceCount,
    annulledCount: counts.annulledCount,
  };
}
