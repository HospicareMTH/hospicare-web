import { ACTIVITY_LOG_PATH } from "@/modules/activity-log";

import { describeCountWithShare } from "../indicator-values";
import type { AccessesReport } from "../service";
import {
  IndicatorReportSection,
  type ReportIndicator,
} from "./indicator-report-section";

const REPORT_TITLE_ID = "accesses-report-title";

function listIndicators(report: AccessesReport): ReportIndicator[] {
  return [
    { label: "Usuarios activos", value: report.activeUserCount },
    {
      label: "Con segundo factor activo",
      value: describeCountWithShare(
        report.withTwoFactorCount,
        report.activeUserCount,
        "Sin usuarios activos",
      ),
    },
    {
      label: "Con huella o rostro",
      value: describeCountWithShare(
        report.withPasskeyCount,
        report.activeUserCount,
        "Sin usuarios activos",
      ),
    },
    { label: "Roles", value: report.roleCount },
    { label: "Invitaciones pendientes", value: report.pendingInvitationCount },
    {
      label: `Entradas del registro de actividad en los últimos ${report.windowDays} días`,
      value: report.activityInWindowCount,
    },
    {
      label: `Exportaciones a Excel en los últimos ${report.windowDays} días`,
      value: report.spreadsheetExportsInWindowCount,
    },
  ];
}

export function AccessesReportSection({ report }: { report: AccessesReport }) {
  return (
    <IndicatorReportSection
      titleId={REPORT_TITLE_ID}
      title="Accesos"
      description="Cuentas activas, segundo factor, huella o rostro, roles, invitaciones pendientes, actividad y exportaciones a Excel de la última semana."
      link={
        report.canViewActivityLog
          ? { href: ACTIVITY_LOG_PATH, label: "Ver registro de actividad" }
          : null
      }
      indicators={listIndicators(report)}
    />
  );
}
