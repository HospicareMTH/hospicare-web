import { forbidden } from "next/navigation";

import { REPORTS_DESTINATION } from "@/components/shared/navigation";
import {
  countActiveUsers,
  countPendingInvitations,
  countRoles,
  type CurrentUser,
  filterAllowedDestinations,
  getCurrentUser,
  hasPermission,
  type UserAccess,
} from "@/modules/access";
import { ACTIVITY_LOG_LIST_EXPORTED_ACTION } from "@/modules/activity-log";
import {
  ADMISSION_INTERVIEW_LIST_EXPORTED_ACTION,
  type AdmissionsReport,
  countRecentAdmissionInterviewsByDay,
  getAdmissionsReport,
  listPendingDecisionInterviews,
  type PendingDecisionInterview,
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
import {
  countRecentDailyEvolutions,
  countRecentDailyEvolutionsByDay,
} from "@/modules/daily-evolutions";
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
  type GuestInCare,
  type GuestsReport,
  listAcceptedInterviewIds,
  listGuestsInCare,
} from "@/modules/guests";
import {
  countRecentMedicalOrders,
  countRecentMedicalOrdersByDay,
} from "@/modules/medical-orders";
import { runInTransactionAs } from "@/platform/database/client";
import {
  type DailyCount,
  getReportWindowStart,
  listReportWindowDates,
  REPORT_WINDOW_DAYS,
} from "@/platform/dates";
import { type OperationResult, SUCCESS } from "@/platform/operation-result";

import { findHomeViewPreference, upsertHomeViewPreference } from "./repository";
import type { HomeViewPreference } from "./schemas";
import type { HomeBlock } from "./tables";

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

// RF-DAS-01: Reportes se abre con el permiso de al menos uno de sus reportes.
export async function requireAnyReportPermission(): Promise<CurrentUser> {
  const currentUser = await getCurrentUser();
  if (
    filterAllowedDestinations(currentUser.access, [REPORTS_DESTINATION])
      .length === 0
  ) {
    forbidden();
  }
  return currentUser;
}

// RF-DAS-03: sin preferencia guardada, todos los bloques visibles y la actividad en números.
export const DEFAULT_HOME_VIEW_PREFERENCE: HomeViewPreference = {
  hiddenBlocks: [],
  weeklyActivityView: "numbers",
};

export async function getHomeViewPreference(
  userId: string,
): Promise<HomeViewPreference> {
  return (await findHomeViewPreference(userId)) ?? DEFAULT_HOME_VIEW_PREFERENCE;
}

export async function saveHomeViewPreference(
  userId: string,
  preference: HomeViewPreference,
): Promise<OperationResult> {
  await runInTransactionAs(userId, (transaction) =>
    upsertHomeViewPreference(transaction, userId, preference),
  );
  return SUCCESS;
}

export type WeeklyActivityKind =
  "dailyEvolutions" | "medicalOrders" | "admissionInterviews";

export type WeeklyActivitySeries = {
  kind: WeeklyActivityKind;
  total: number;
  dailyCounts: DailyCount[];
};

export type WeeklyActivity = {
  windowDates: string[];
  series: WeeklyActivitySeries[];
};

export type HomeOverview = {
  availableBlocks: HomeBlock[];
  preference: HomeViewPreference;
  weeklyActivity: WeeklyActivity | null;
  guestsInCare: GuestInCare[] | null;
  pendingInterviews: PendingDecisionInterview[] | null;
  canCreateInterview: boolean;
  canCreateGuest: boolean;
};

function toSeries(
  kind: WeeklyActivityKind,
  dailyCounts: DailyCount[],
): WeeklyActivitySeries {
  return {
    kind,
    total: dailyCounts.reduce((total, { count }) => total + count, 0),
    dailyCounts,
  };
}

// 7.2: evoluciones e indicaciones con el reporte Seguimiento clínico; entrevistas con el de Admisiones.
async function getWeeklyActivityFor(
  access: UserAccess,
  now: Date,
): Promise<WeeklyActivity | null> {
  const canViewClinicalActivity = hasPermission(
    access,
    "dashboard.clinical_follow_up.view",
  );
  const canViewAdmissionsActivity = hasPermission(
    access,
    "dashboard.admissions.view",
  );
  if (!canViewClinicalActivity && !canViewAdmissionsActivity) {
    return null;
  }
  const [dailyEvolutions, medicalOrders, admissionInterviews] =
    await Promise.all([
      canViewClinicalActivity ? countRecentDailyEvolutionsByDay(now) : null,
      canViewClinicalActivity ? countRecentMedicalOrdersByDay(now) : null,
      canViewAdmissionsActivity
        ? countRecentAdmissionInterviewsByDay(now)
        : null,
    ]);
  const series = [
    dailyEvolutions && toSeries("dailyEvolutions", dailyEvolutions),
    medicalOrders && toSeries("medicalOrders", medicalOrders),
    admissionInterviews && toSeries("admissionInterviews", admissionInterviews),
  ].filter((entry): entry is WeeklyActivitySeries => entry !== null);
  return { windowDates: listReportWindowDates(now), series };
}

async function getPendingInterviewsFor(
  access: UserAccess,
): Promise<PendingDecisionInterview[] | null> {
  if (!hasPermission(access, "admissions.interviews.view")) {
    return null;
  }
  return listPendingDecisionInterviews(await listAcceptedInterviewIds());
}

// RF-DAS-01: cada bloque se consulta solo si el rol tiene su permiso; los ocultos tampoco se consultan.
export async function getHomeOverviewFor(
  { access }: CurrentUser,
  now: Date = new Date(),
): Promise<HomeOverview> {
  const preference = await getHomeViewPreference(access.userId);
  const isShown = (block: HomeBlock) =>
    !preference.hiddenBlocks.includes(block);
  const [weeklyActivity, guestsInCare, pendingInterviews] = await Promise.all([
    isShown("weekly_activity") ? getWeeklyActivityFor(access, now) : null,
    isShown("guests_in_care") && hasPermission(access, "guests.records.view")
      ? listGuestsInCare(now)
      : null,
    isShown("pending_interviews") ? getPendingInterviewsFor(access) : null,
  ]);
  return {
    availableBlocks: listAvailableBlocks(access),
    preference,
    weeklyActivity,
    guestsInCare,
    pendingInterviews,
    canCreateInterview: hasPermission(access, "admissions.interviews.create"),
    canCreateGuest: hasPermission(access, "guests.records.manual_create"),
  };
}

function listAvailableBlocks(access: UserAccess): HomeBlock[] {
  const blocks: HomeBlock[] = [];
  if (
    hasPermission(access, "dashboard.clinical_follow_up.view") ||
    hasPermission(access, "dashboard.admissions.view")
  ) {
    blocks.push("weekly_activity");
  }
  if (hasPermission(access, "guests.records.view")) {
    blocks.push("guests_in_care");
  }
  if (hasPermission(access, "admissions.interviews.view")) {
    blocks.push("pending_interviews");
  }
  return blocks;
}
