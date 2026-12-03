import { Suspense } from "react";

import { LoadingStatus } from "@/components/shared/loading-status";
import type { UserAccess } from "@/modules/access";

import {
  getAccessesReportFor,
  getAdmissionsReportFor,
  getClinicalFollowUpReportFor,
  getDataQualityReport,
  getEpicrisesReportFor,
  getGeneralOperationReportFor,
  getGuestsReportFor,
  requireAnyReportPermission,
} from "../service";
import { AccessesReportSection } from "./accesses-report";
import { AdmissionsReportSection } from "./admissions-report";
import { ClinicalFollowUpReportSection } from "./clinical-follow-up-report";
import { DataQualityReportSection } from "./data-quality-report";
import { EpicrisesReportSection } from "./epicrises-report";
import { GeneralOperationReportSection } from "./general-operation-report";
import { GuestsReportSection } from "./guests-report";

async function DashboardReportsContent({ access }: { access: UserAccess }) {
  const [
    generalOperationReport,
    admissionsReport,
    guestsReport,
    epicrisesReport,
    clinicalFollowUpReport,
    dataQualityReport,
    accessesReport,
  ] = await Promise.all([
    getGeneralOperationReportFor(access),
    getAdmissionsReportFor(access),
    getGuestsReportFor(access),
    getEpicrisesReportFor(access),
    getClinicalFollowUpReportFor(access),
    getDataQualityReport(access),
    getAccessesReportFor(access),
  ]);
  return (
    <div className="flex flex-col gap-10">
      {generalOperationReport && (
        <GeneralOperationReportSection report={generalOperationReport} />
      )}
      {admissionsReport && (
        <AdmissionsReportSection report={admissionsReport} />
      )}
      {guestsReport && <GuestsReportSection report={guestsReport} />}
      {epicrisesReport && <EpicrisesReportSection report={epicrisesReport} />}
      {clinicalFollowUpReport && (
        <ClinicalFollowUpReportSection report={clinicalFollowUpReport} />
      )}
      {dataQualityReport && (
        <DataQualityReportSection report={dataQualityReport} />
      )}
      {accessesReport && <AccessesReportSection report={accessesReport} />}
    </div>
  );
}

export async function ReportsScreen() {
  const { access } = await requireAnyReportPermission();
  return (
    <Suspense fallback={<LoadingStatus label="Cargando reportes…" />}>
      <DashboardReportsContent access={access} />
    </Suspense>
  );
}
