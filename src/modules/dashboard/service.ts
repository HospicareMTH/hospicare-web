import {
  countActiveUsers,
  countPendingInvitations,
  countRoles,
  hasPermission,
  type UserAccess,
} from "@/modules/access";
import { ACTIVITY_LOG_LIST_EXPORTED_ACTION } from "@/modules/activity-log";
import {
  ADMISSION_INTERVIEW_LIST_EXPORTED_ACTION,
  type AdmissionsReport,
  getAdmissionsReport,
} from "@/modules/admissions";
import {
  type AttachmentsReport,
  getAttachmentsReport,
} from "@/modules/attachments";
import { countActionsSince, countAuditEntriesSince } from "@/modules/audit";
import {
  buildCatalogHref,
  type CatalogGroup,
  countActiveCatalogEntries,
  listVisibleCatalogs,
} from "@/modules/catalogs";
import { countRecentFolderPrints } from "@/modules/clinical-folder";
import { countRecentDailyEvolutions } from "@/modules/daily-evolutions";
import {
  EPICRISIS_LIST_EXPORTED_ACTION,
  type EpicrisesReport,
  getEpicrisesReport,
} from "@/modules/epicrises";
import {
  type EvaluationFindingsReport,
  getEvaluationFindingsReport,
} from "@/modules/evaluations";
import {
  GUEST_LIST_EXPORTED_ACTION,
  getGuestsReport,
  type GuestsReport,
  listAcceptedInterviewIds,
} from "@/modules/guests";
import { countRecentMedicalOrders } from "@/modules/medical-orders";
import { getReportWindowStart, REPORT_WINDOW_DAYS } from "@/platform/dates";

export type ActiveCatalogEntryRow = {
  slug: string;
  label: string;
  group: CatalogGroup;
  activeCount: number;
  href: string | null;
};

export type CoverageCount = {
  withHealthInsuranceCount: number;
  activeCount: number;
};

export type DataQualityReport = {
  healthInsuranceCoverage: { interviews: CoverageCount; guests: CoverageCount };
  activeCatalogEntries: ActiveCatalogEntryRow[];
  attachments: AttachmentsReport;
};

export async function getDataQualityReport(
  access: UserAccess,
): Promise<DataQualityReport | null> {
  if (!hasPermission(access, "dashboard.data_quality.view")) {
    return null;
  }
  const visibleSlugs = new Set(
    listVisibleCatalogs(access).map((catalog) => catalog.slug),
  );
  const [entries, attachments, admissionsReport, guestsReport] =
    await Promise.all([
      countActiveCatalogEntries(),
      getAttachmentsReport(),
      listAcceptedInterviewIds().then((acceptedInterviewIds) =>
        getAdmissionsReport(acceptedInterviewIds),
      ),
      getGuestsReport(),
    ]);
  return {
    // 7.2: completitud de cobertura en entrevistas vigentes y huéspedes vigentes.
    healthInsuranceCoverage: {
      interviews: {
        withHealthInsuranceCount: admissionsReport.withHealthInsuranceCount,
        activeCount: admissionsReport.activeCount,
      },
      guests: {
        withHealthInsuranceCount: guestsReport.withHealthInsuranceCount,
        activeCount: guestsReport.activeCount,
      },
    },
    activeCatalogEntries: entries.map((entry) => ({
      ...entry,
      href: visibleSlugs.has(entry.slug) ? buildCatalogHref(entry.slug) : null,
    })),
    attachments,
  };
}

export type AccessesReport = {
  windowDays: number;
  activeUserCount: number;
  withTwoFactorCount: number;
  roleCount: number;
  pendingInvitationCount: number;
  activityInWindowCount: number;
  spreadsheetExportsInWindowCount: number;
  canViewActivityLog: boolean;
};

// RF-TAB-02 y 7.2: las exportaciones a Excel de los cuatro listados que la permiten.
const LIST_EXPORTED_ACTIONS = [
  GUEST_LIST_EXPORTED_ACTION,
  ADMISSION_INTERVIEW_LIST_EXPORTED_ACTION,
  EPICRISIS_LIST_EXPORTED_ACTION,
  ACTIVITY_LOG_LIST_EXPORTED_ACTION,
];

export async function getAccessesReportFor(
  access: UserAccess,
  now: Date = new Date(),
): Promise<AccessesReport | null> {
  if (!hasPermission(access, "dashboard.accesses.view")) {
    return null;
  }
  const windowStart = getReportWindowStart(now);
  const [
    users,
    roleCount,
    pendingInvitationCount,
    activityInWindowCount,
    spreadsheetExportsInWindowCount,
  ] = await Promise.all([
    countActiveUsers(now),
    countRoles(),
    countPendingInvitations(now),
    countAuditEntriesSince(windowStart),
    countActionsSince(LIST_EXPORTED_ACTIONS, windowStart),
  ]);
  return {
    windowDays: REPORT_WINDOW_DAYS,
    activeUserCount: users.activeCount,
    withTwoFactorCount: users.withTwoFactorCount,
    roleCount,
    pendingInvitationCount,
    activityInWindowCount,
    spreadsheetExportsInWindowCount,
    canViewActivityLog: hasPermission(access, "admin.logs.view"),
  };
}

// 7.2: las altas de registros clínicos, también las que después se anularon.
const CLINICAL_RECORD_CREATED_ACTIONS = [
  "admission_interview.created",
  "guest.created_from_admission",
  "guest.created_manually",
  "cam_evaluation.created",
  "physical_evaluation.created",
  "daily_evolution.created",
  "daily_evolution_clarification.created",
  "medical_order.created",
  "medical_order_clarification.created",
  "attachment.uploaded",
  "epicrisis.created",
];

export type GeneralOperationReport = {
  windowDays: number;
  guestsInCareCount: number;
  pendingDecisionCount: number;
  clinicalRecordsCreatedInWindowCount: number;
};

export async function getGeneralOperationReportFor(
  access: UserAccess,
  now: Date = new Date(),
): Promise<GeneralOperationReport | null> {
  if (!hasPermission(access, "dashboard.general_operation.view")) {
    return null;
  }
  const [guestsReport, admissionsReport, clinicalRecordsCreatedInWindowCount] =
    await Promise.all([
      getGuestsReport(),
      listAcceptedInterviewIds().then((acceptedInterviewIds) =>
        getAdmissionsReport(acceptedInterviewIds, now),
      ),
      countActionsSince(
        CLINICAL_RECORD_CREATED_ACTIONS,
        getReportWindowStart(now),
      ),
    ]);
  return {
    windowDays: REPORT_WINDOW_DAYS,
    guestsInCareCount: guestsReport.inCareCount,
    pendingDecisionCount: admissionsReport.pendingDecisionCount,
    clinicalRecordsCreatedInWindowCount,
  };
}

export type AdmissionsReportView = AdmissionsReport & {
  canViewInterviews: boolean;
};

export async function getAdmissionsReportFor(
  access: UserAccess,
): Promise<AdmissionsReportView | null> {
  if (!hasPermission(access, "dashboard.admissions.view")) {
    return null;
  }
  return {
    ...(await getAdmissionsReport(await listAcceptedInterviewIds())),
    canViewInterviews: hasPermission(access, "admissions.interviews.view"),
  };
}

export type GuestsReportView = GuestsReport & {
  windowDays: number;
  printedFolderInWindowCount: number;
  canViewGuests: boolean;
};

export async function getGuestsReportFor(
  access: UserAccess,
  now: Date = new Date(),
): Promise<GuestsReportView | null> {
  if (!hasPermission(access, "dashboard.guests.view")) {
    return null;
  }
  const [report, printedFolderInWindowCount] = await Promise.all([
    getGuestsReport(),
    countRecentFolderPrints(now),
  ]);
  return {
    ...report,
    windowDays: REPORT_WINDOW_DAYS,
    printedFolderInWindowCount,
    canViewGuests: hasPermission(access, "guests.records.view"),
  };
}

export type EpicrisesReportView = EpicrisesReport & {
  canViewEpicrises: boolean;
};

export async function getEpicrisesReportFor(
  access: UserAccess,
  now: Date = new Date(),
): Promise<EpicrisesReportView | null> {
  if (!hasPermission(access, "dashboard.epicrises.view")) {
    return null;
  }
  return {
    ...(await getEpicrisesReport(now)),
    canViewEpicrises: hasPermission(access, "epicrises.records.view"),
  };
}

export type ClinicalFollowUpReport = EvaluationFindingsReport & {
  windowDays: number;
  recentDailyEvolutionCount: number;
  recentMedicalOrderCount: number;
};

export async function getClinicalFollowUpReportFor(
  access: UserAccess,
  now: Date = new Date(),
): Promise<ClinicalFollowUpReport | null> {
  if (!hasPermission(access, "dashboard.clinical_follow_up.view")) {
    return null;
  }
  return {
    ...(await getEvaluationFindingsReport()),
    windowDays: REPORT_WINDOW_DAYS,
    recentDailyEvolutionCount: await countRecentDailyEvolutions(now),
    recentMedicalOrderCount: await countRecentMedicalOrders(now),
  };
}
