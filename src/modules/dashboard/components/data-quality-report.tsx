import Link from "next/link";

import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AttachmentsReport } from "@/modules/attachments";
import { CATALOG_GROUP_LABELS, type CatalogGroup } from "@/modules/catalogs";

import { describeCountWithShare } from "../indicator-values";
import type { ActiveCatalogEntryRow, DataQualityReport } from "../service";

const REPORT_TITLE_ID = "data-quality-report-title";

const REPORTED_GROUPS: CatalogGroup[] = ["admissions", "guests"];

function countClassName(count: number): string {
  return count === 0
    ? "text-right text-muted-foreground tabular-nums"
    : "text-right font-medium tabular-nums";
}

function ActiveCatalogEntriesTable({
  group,
  entries,
}: {
  group: CatalogGroup;
  entries: ActiveCatalogEntryRow[];
}) {
  const groupLabel = CATALOG_GROUP_LABELS[group];
  return (
    <div className="overflow-hidden rounded-xl border">
      <Table className="text-base">
        <TableHeader className="bg-muted/60">
          <TableRow className="hover:bg-transparent">
            <TableHead className="font-semibold text-foreground">
              {groupLabel}
            </TableHead>
            <TableHead className="w-24 text-right font-semibold text-foreground">
              Activas
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map((entry) => (
            <TableRow key={entry.slug} className="h-11">
              <TableCell className="whitespace-normal">
                {entry.href ? (
                  <Link
                    href={entry.href}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {entry.label}
                  </Link>
                ) : (
                  entry.label
                )}
              </TableCell>
              <TableCell className={countClassName(entry.activeCount)}>
                {entry.activeCount}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// 7.2: completitud de cobertura, para ver dónde falta cargar la obra social.
function HealthInsuranceCoverageTable({
  coverage,
}: {
  coverage: DataQualityReport["healthInsuranceCoverage"];
}) {
  const rows = [
    {
      label: "Entrevistas vigentes",
      value: describeCountWithShare(
        coverage.interviews.withHealthInsuranceCount,
        coverage.interviews.activeCount,
        "Sin entrevistas",
      ),
    },
    {
      label: "Huéspedes vigentes",
      value: describeCountWithShare(
        coverage.guests.withHealthInsuranceCount,
        coverage.guests.activeCount,
        "Sin huéspedes",
      ),
    },
  ];
  return (
    <div className="overflow-hidden rounded-xl border">
      <Table className="text-base">
        <TableHeader className="bg-muted/60">
          <TableRow className="hover:bg-transparent">
            <TableHead className="font-semibold text-foreground">
              Obra social cargada
            </TableHead>
            <TableHead className="text-right font-semibold text-foreground">
              Con obra social
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.label} className="h-11">
              <TableCell className="whitespace-normal">{row.label}</TableCell>
              <TableCell className="text-right font-medium tabular-nums">
                {row.value}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

// RF-DAS-02 y 7.2: adjuntos clínicos vigentes de entrevistas y evaluaciones físicas de ingreso.
function ClinicalAttachmentsTable({ report }: { report: AttachmentsReport }) {
  const rows = [
    { label: "Entrevistas", count: report.interviewAttachmentCount },
    {
      label: "Evaluaciones físicas de ingreso",
      count: report.physicalEvaluationAttachmentCount,
    },
  ];
  const total =
    report.interviewAttachmentCount + report.physicalEvaluationAttachmentCount;
  return (
    <div className="overflow-hidden rounded-xl border">
      <Table className="text-base">
        <TableHeader className="bg-muted/60">
          <TableRow className="hover:bg-transparent">
            <TableHead className="font-semibold text-foreground">
              Adjuntos clínicos
            </TableHead>
            <TableHead className="w-24 text-right font-semibold text-foreground">
              Vigentes
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.label} className="h-11">
              <TableCell className="whitespace-normal">{row.label}</TableCell>
              <TableCell className={countClassName(row.count)}>
                {row.count}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow className="h-11 hover:bg-transparent">
            <TableCell className="font-semibold">Total</TableCell>
            <TableCell className="text-right font-semibold tabular-nums">
              {total}
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  );
}

export function DataQualityReportSection({
  report,
}: {
  report: DataQualityReport;
}) {
  return (
    <section aria-labelledby={REPORT_TITLE_ID} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id={REPORT_TITLE_ID} className="text-lg font-semibold">
          Calidad de datos
        </h2>
        <p className="text-base text-muted-foreground">
          Obra social cargada, adjuntos clínicos vigentes y opciones activas por
          catálogo.
        </p>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <HealthInsuranceCoverageTable
          coverage={report.healthInsuranceCoverage}
        />
        <ClinicalAttachmentsTable report={report.attachments} />
        {REPORTED_GROUPS.map((group) => (
          <ActiveCatalogEntriesTable
            key={group}
            group={group}
            entries={report.activeCatalogEntries.filter(
              (entry) => entry.group === group,
            )}
          />
        ))}
      </div>
    </section>
  );
}
