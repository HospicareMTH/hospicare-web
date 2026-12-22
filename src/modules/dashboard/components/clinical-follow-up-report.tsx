import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import {
  describeEvaluatedShare,
  formatAverage,
  NO_EVALUATIONS_LABEL,
} from "../indicator-values";
import type { ClinicalFollowUpReport } from "../service";
import {
  IndicatorReportSection,
  type ReportIndicator,
} from "./indicator-report-section";

const REPORT_TITLE_ID = "clinical-follow-up-report-title";

function listIndicators(report: ClinicalFollowUpReport): ReportIndicator[] {
  return [
    {
      label: "Delirium probable en la evaluación CAM",
      value: describeEvaluatedShare(
        report.deliriumLikelyCount,
        report.camEvaluatedCount,
      ),
    },
    {
      label: "Úlceras en la evaluación física de ingreso",
      value: describeEvaluatedShare(
        report.pressureUlcerCount,
        report.physicalEvaluatedCount,
      ),
    },
    {
      label: `Evoluciones registradas en los últimos ${report.windowDays} días`,
      value: report.recentDailyEvolutionCount,
    },
    {
      label: `Indicaciones registradas en los últimos ${report.windowDays} días`,
      value: report.recentMedicalOrderCount,
    },
    {
      label: `Reuniones de equipo registradas en los últimos ${report.windowDays} días`,
      value: report.recentTeamMeetingCount,
    },
  ];
}

function describeEvaluatedGuests(count: number): string {
  return count === 1
    ? "Sobre 1 huésped con evaluación física de ingreso."
    : `Sobre ${count} huéspedes con evaluación física de ingreso.`;
}

// 7.2: promedio de cada síntoma de la ESAS, de 0 a 10, sobre los huéspedes vigentes evaluados.
function EsasAveragesTable({ report }: { report: ClinicalFollowUpReport }) {
  const hasEvaluations = report.physicalEvaluatedCount > 0;
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-hidden rounded-xl border">
        <Table className="text-base">
          <TableHeader className="bg-muted/60">
            <TableRow className="hover:bg-transparent">
              <TableHead className="font-semibold text-foreground">
                Síntoma de la ESAS
              </TableHead>
              <TableHead className="text-right font-semibold text-foreground">
                Promedio de 0 a 10
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {hasEvaluations ? (
              report.esasAverages.map(({ label, average }) => (
                <TableRow key={label} className="h-11">
                  <TableCell className="whitespace-normal">{label}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {average === null
                      ? NO_EVALUATIONS_LABEL
                      : formatAverage(average)}
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow className="h-11 hover:bg-transparent">
                <TableCell
                  colSpan={2}
                  className="whitespace-normal text-muted-foreground"
                >
                  {NO_EVALUATIONS_LABEL}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {hasEvaluations && (
        <p className="text-sm text-muted-foreground">
          {describeEvaluatedGuests(report.physicalEvaluatedCount)}
        </p>
      )}
    </div>
  );
}

export function ClinicalFollowUpReportSection({
  report,
}: {
  report: ClinicalFollowUpReport;
}) {
  return (
    <IndicatorReportSection
      titleId={REPORT_TITLE_ID}
      title="Seguimiento clínico"
      description="Hallazgos de las evaluaciones de los huéspedes vigentes, promedio de la ESAS y actividad de la evolución diaria, de las indicaciones y de las reuniones de equipo."
      link={null}
      indicators={listIndicators(report)}
    >
      <EsasAveragesTable report={report} />
    </IndicatorReportSection>
  );
}
