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
import { type EpicrisisPrint, listEpicrisisPrints } from "@/modules/epicrises";
import {
  type EvaluationPrint,
  findCamEvaluationPrint,
  findPhysicalEvaluationPrint,
  type PhysicalEvaluationPrint,
} from "@/modules/evaluations";
import type { GuestPrint } from "@/modules/guests";
import {
  listMedicalOrderDocuments,
  type MedicalOrderDocument,
} from "@/modules/medical-orders";
import { getReportWindowStart } from "@/platform/dates";

export type ClinicalFolder = {
  guest: GuestPrint;
  interview: AdmissionInterviewPrint | null;
  dailyEvolutions: DailyEvolutionPrint[];
  medicalOrders: MedicalOrderDocument[];
  camEvaluation: EvaluationPrint | null;
  physicalEvaluation: PhysicalEvaluationPrint | null;
  annexes: AnnexPrint[];
  epicrises: EpicrisisPrint[];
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

// RF-DOC-02: la carpeta reúne todo lo registrado, sin depender de los permisos de ver de cada parte.
export async function loadClinicalFolder(
  access: UserAccess,
  guest: GuestPrint,
  generatedByName: string,
  generatedAt: Date = new Date(),
): Promise<ClinicalFolder> {
  const guestId = guest.guest.id;
  const admissionInterviewId = guest.guest.admissionInterviewId;
  const [
    interview,
    dailyEvolutions,
    medicalOrders,
    camEvaluation,
    physicalEvaluation,
    epicrises,
  ] = await Promise.all([
    findLinkedInterview(access, admissionInterviewId),
    listDailyEvolutionPrints(guestId),
    listMedicalOrderDocuments(guest.guest),
    findCamEvaluationPrint(guestId),
    findPhysicalEvaluationPrint(guestId),
    listEpicrisisPrints(guestId),
  ]);
  const annexes = await listAnnexPrints({
    admissionInterviewId,
    physicalEvaluationId: physicalEvaluation?.evaluationId ?? null,
  });
  return {
    guest,
    interview,
    dailyEvolutions,
    medicalOrders,
    camEvaluation,
    physicalEvaluation,
    annexes,
    epicrises,
    generatedAt,
    generatedByName,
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
