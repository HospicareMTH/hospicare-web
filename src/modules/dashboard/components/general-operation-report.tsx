import type { GeneralOperationReport } from "../service";
import {
  IndicatorReportSection,
  type ReportIndicator,
} from "./indicator-report-section";

const REPORT_TITLE_ID = "general-operation-report-title";

function listIndicators(report: GeneralOperationReport): ReportIndicator[] {
  return [
    { label: "Huéspedes en internación", value: report.guestsInCareCount },
    {
      label: "Entrevistas pendientes de decisión",
      value: report.pendingDecisionCount,
    },
    {
      label: `Registros clínicos cargados en los últimos ${report.windowDays} días`,
      value: report.clinicalRecordsCreatedInWindowCount,
    },
  ];
}

export function GeneralOperationReportSection({
  report,
}: {
  report: GeneralOperationReport;
}) {
  return (
    <IndicatorReportSection
      titleId={REPORT_TITLE_ID}
      title="Operación general"
      description="Cómo está hoy la operación: quiénes están internados, qué entrevistas esperan una decisión y cuánto se cargó en la última semana."
      link={null}
      indicators={listIndicators(report)}
    />
  );
}
