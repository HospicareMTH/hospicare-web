import { findSigner, findUserNames, type UserAccess } from "@/modules/access";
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
import {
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
  getBusinessDate,
} from "@/platform/dates";
import { toDniSearchTerm } from "@/platform/dni";
import { type ListPage, resolvePageWindow } from "@/platform/list-query";
import type { FailedActionResult } from "@/platform/operation-result";

import {
  countEpicrisisRecords,
  type EpicrisisRecord,
  type EpicrisisSearch,
  findActiveEpicrisisOfGuest,
  findEpicrisisRecord,
  findSedationSelections,
  insertEpicrisisRecord,
  insertSedationSelections,
  listEpicrisisRecords,
  type SedationSelections,
  type SelectedOption,
} from "./repository";
import {
  EPICRISIS_DEPENDENT_FIELD_MESSAGES,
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
  clinicalRecordNumber: number;
};

export type EpicrisisIssuanceForm = {
  guest: EpicrisisGuestIdentity;
  prefill: EpicrisisInput;
  catalogs: EpicrisisCatalogFields;
  sedationReasonOtherOptionId: string | null;
  editWindow: EditWindow;
  editWindowLabel: string;
  today: string;
};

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
    clinicalRecordNumber: guest.clinicalRecordNumber,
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
    prefill,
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
      prefill,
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

const CATALOG_FIELDS: {
  field: Extract<
    EpicrisisField,
    | "healthInsuranceOptionId"
    | "sedationMedicationOptionIds"
    | "sedationReasonOptionIds"
  >;
  catalog: CatalogKey;
}[] = [
  { field: "healthInsuranceOptionId", catalog: "health_insurance" },
  {
    field: "sedationMedicationOptionIds",
    catalog: "epicrisis_sedation_medication",
  },
  { field: "sedationReasonOptionIds", catalog: "epicrisis_sedation_reason" },
];

function selectedIdsOf(
  details: EpicrisisDetails,
  field: (typeof CATALOG_FIELDS)[number]["field"],
): string[] {
  const value = details[field];
  if (value === null) {
    return [];
  }
  return typeof value === "string" ? [value] : value;
}

async function findIssuanceErrors(
  transaction: DatabaseTransaction,
  details: EpicrisisDetails,
  guest: GuestToClose,
  sedationReasonOtherOptionId: string | null,
): Promise<FieldErrors> {
  const fieldErrors: FieldErrors = {};
  const savedHealthInsurance = guest.healthInsuranceOptionId
    ? [guest.healthInsuranceOptionId]
    : [];
  // Una transacción usa una sola conexión: las consultas van una detrás de otra.
  for (const { field, catalog } of CATALOG_FIELDS) {
    const result = await validateCatalogSelection(
      transaction,
      catalog,
      selectedIdsOf(details, field),
      field === "healthInsuranceOptionId" ? savedHealthInsurance : [],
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
  // RN-12 y RN-13: el detalle se pide solo con el motivo de sistema "Otro".
  const normalizedDetails: EpicrisisDetails = {
    ...details,
    sedationReasonOtherDetail: isOtherReasonSelected(
      details,
      sedationReasonOtherOptionId,
    )
      ? details.sedationReasonOtherDetail
      : null,
  };
  const { sedationMedicationOptionIds, sedationReasonOptionIds, ...columns } =
    normalizedDetails;
  const [healthInsurance, medications, reasons] = await Promise.all([
    listSelectedOptions(
      "health_insurance",
      selectedIdsOf(normalizedDetails, "healthInsuranceOptionId"),
    ),
    listSelectedOptions(
      "epicrisis_sedation_medication",
      sedationMedicationOptionIds,
    ),
    listSelectedOptions("epicrisis_sedation_reason", sedationReasonOptionIds),
  ]);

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
    const fieldErrors = await findIssuanceErrors(
      transaction,
      normalizedDetails,
      guest,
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
