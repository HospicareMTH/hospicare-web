import { EPICRISES_DESTINATION } from "@/components/shared/navigation";

import type { EpicrisesReportView } from "../service";
import {
  IndicatorReportSection,
  type ReportIndicator,
} from "./indicator-report-section";

const REPORT_TITLE_ID = "epicrises-report-title";

function listIndicators(report: EpicrisesReportView): ReportIndicator[] {
  return [
    { label: "Activas", value: report.activeCount },
    {
      label: `Emitidas en los últimos ${report.windowDays} días`,
      value: report.issuedInWindowCount,
    },
    { label: "Anuladas en total", value: report.annulledCount },
  ];
}

export function EpicrisesReportSection({
  report,
}: {
  report: EpicrisesReportView;
}) {
  return (
    <IndicatorReportSection
      titleId={REPORT_TITLE_ID}
      title="Epicrisis"
      description={`Epicrisis activas, emitidas en los últimos ${report.windowDays} días y anuladas.`}
      link={
        report.canViewEpicrises
          ? { href: EPICRISES_DESTINATION.href, label: "Ver epicrisis" }
          : null
      }
      indicators={listIndicators(report)}
    />
  );
}
