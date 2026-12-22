import type { UserAccess } from "@/modules/access";
import {
  type AdmissionInterviewPrint,
  findAdmissionInterviewPrint,
} from "@/modules/admissions";
import { type AnnexPrint, listAnnexPrints } from "@/modules/attachments";
import { countActionsSince, recordDocumentAccess } from "@/modules/audit";
import {
  type DailyEvolutionPrint,
  listDailyEvolutionPrints,
} from "@/modules/daily-evolutions";
import {
  type EpicrisisPrint,
  listAnnulledEpicrisisSummaries,
  listEpicrisisPrints,
} from "@/modules/epicrises";
import {
  type EvaluationPrint,
  findCamEvaluationPrint,
  findPhysicalEvaluationPrint,
  type PhysicalEvaluationPrint,
} from "@/modules/evaluations";
import {
  COMPLETE_FOLDER_SELECTION,
  type FolderPrintOption,
  type FolderPrintOptions,
  type FolderSelection,
  type GuestPrint,
} from "@/modules/guests";
import {
  listMedicalOrderDocuments,
  type MedicalOrderDocument,
} from "@/modules/medical-orders";
import {
  listTeamMeetingPrints,
  type TeamMeetingPrint,
} from "@/modules/team-meetings";
import { formatDate, getReportWindowStart } from "@/platform/dates";

import { UNPRINTABLE_ANNEX_REASONS } from "./pdf/annexes";

export type ClinicalFolder = {
  guest: GuestPrint;
  interview: AdmissionInterviewPrint | null;
  dailyEvolutions: DailyEvolutionPrint[];
  medicalOrders: MedicalOrderDocument[];
  teamMeetings: TeamMeetingPrint[];
  camEvaluation: EvaluationPrint | null;
  physicalEvaluation: PhysicalEvaluationPrint | null;
  annexes: AnnexPrint[];
  excludedAttachmentCount: number;
  epicrises: EpicrisisPrint[];
  excludedAnnulledEpicrisisCount: number;
  generatedAt: Date;
  generatedByName: string;
};

async function findLinkedInterview(
  access: UserAccess,
  interviewId: string | null,
): Promise<AdmissionInterviewPrint | null> {
  if (!interviewId) {
    return null;
  }
  const interview = await findAdmissionInterviewPrint(access, interviewId);
  if (!interview) {
    throw new Error("No existe la entrevista vinculada al huésped.");
  }
  return interview;
}

function isSelected(
  selectedIds: readonly string[] | null,
  id: string,
): boolean {
  return selectedIds === null || selectedIds.includes(id);
}

// RF-DOC-02: la epicrisis vigente sale siempre; las anuladas, solo las elegidas.
function selectEpicrises(
  epicrises: readonly EpicrisisPrint[],
  selectedIds: readonly string[] | null,
): EpicrisisPrint[] {
  return epicrises.filter(
    (epicrisis) =>
      !epicrisis.isAnnulled || isSelected(selectedIds, epicrisis.id),
  );
}

// RF-DOC-02: la carpeta reúne todo lo registrado, sin depender de los permisos de ver de cada parte.
export async function loadClinicalFolder(
  access: UserAccess,
  guest: GuestPrint,
  generatedByName: string,
  selection: FolderSelection = COMPLETE_FOLDER_SELECTION,
  generatedAt: Date = new Date(),
): Promise<ClinicalFolder> {
  const guestId = guest.guest.id;
  const admissionInterviewId = guest.guest.admissionInterviewId;
  const [
    interview,
    dailyEvolutions,
    medicalOrders,
    teamMeetings,
    camEvaluation,
    physicalEvaluation,
    allEpicrises,
  ] = await Promise.all([
    findLinkedInterview(access, admissionInterviewId),
    listDailyEvolutionPrints(guestId),
    listMedicalOrderDocuments(guest.guest),
    listTeamMeetingPrints(guestId),
    findCamEvaluationPrint(guestId),
    findPhysicalEvaluationPrint(guestId),
    listEpicrisisPrints(guestId),
  ]);
  const allAnnexes = await listAnnexPrints({
    admissionInterviewId,
    physicalEvaluationId: physicalEvaluation?.evaluationId ?? null,
  });
  const annexes = allAnnexes.filter((annex) =>
    isSelected(selection.attachmentIds, annex.id),
  );
  const epicrises = selectEpicrises(
    allEpicrises,
    selection.annulledEpicrisisIds,
  );
  return {
    guest,
    interview,
    dailyEvolutions,
    medicalOrders,
    teamMeetings,
    camEvaluation,
    physicalEvaluation,
    annexes,
    excludedAttachmentCount: allAnnexes.length - annexes.length,
    epicrises,
    excludedAnnulledEpicrisisCount: allEpicrises.length - epicrises.length,
    generatedAt,
    generatedByName,
  };
}

const SELECTION_UNPRINTABLE_REASONS: Partial<
  Record<AnnexPrint["kind"], string>
> = {
  word: UNPRINTABLE_ANNEX_REASONS.word,
  excel: UNPRINTABLE_ANNEX_REASONS.excel,
};

function toAttachmentOption(annex: AnnexPrint): FolderPrintOption {
  return {
    id: annex.id,
    label: annex.selectionLabel,
    unprintableReason: SELECTION_UNPRINTABLE_REASONS[annex.kind] ?? null,
  };
}

// RF-DOC-02 y RF-DOC-05: lo que se puede elegir al imprimir, en el orden de la carpeta.
export async function listFolderPrintOptions(
  guest: GuestPrint,
): Promise<FolderPrintOptions> {
  const guestId = guest.guest.id;
  const [annulledEpicrises, physicalEvaluation] = await Promise.all([
    listAnnulledEpicrisisSummaries(guestId),
    findPhysicalEvaluationPrint(guestId),
  ]);
  const annexes = await listAnnexPrints({
    admissionInterviewId: guest.guest.admissionInterviewId,
    physicalEvaluationId: physicalEvaluation?.evaluationId ?? null,
  });
  return {
    annulledEpicrises: annulledEpicrises.map(
      ({ id, issuedAt, annulledAt }) => ({
        id,
        label: `Emitida el ${formatDate(issuedAt)} · Anulada el ${formatDate(annulledAt)}`,
        unprintableReason: null,
      }),
    ),
    attachments: annexes.map(toAttachmentOption),
  };
}

export const FOLDER_PRINTED_ACTION = "guest.folder_printed";

// RF-DAS-02 y 7.2: cada generación cuenta, también las reimpresiones y las de huéspedes anulados.
export function countRecentFolderPrints(
  now: Date = new Date(),
): Promise<number> {
  return countActionsSince([FOLDER_PRINTED_ACTION], getReportWindowStart(now));
}

export type FolderPrintSummary = {
  pageCount: number;
  includedAttachmentCount: number;
  unprintableAttachmentCount: number;
  excludedAttachmentCount: number;
  excludedAnnulledEpicrisisCount: number;
};

// RF-DOC-06 y R-10: cada generación de la carpeta queda en el registro de actividad.
export function recordClinicalFolderPrint(
  actorUserId: string,
  guestId: string,
  client: { ipAddress: string | null; userAgent: string | null },
  summary: FolderPrintSummary,
): Promise<void> {
  return recordDocumentAccess({
    action: FOLDER_PRINTED_ACTION,
    resource: "guest",
    resourceId: guestId,
    actorUserId,
    ...client,
    details: summary,
  });
}
