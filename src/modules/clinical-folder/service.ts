import type { UserAccess } from "@/modules/access";
import {
  type AdmissionInterviewPrint,
  findAdmissionInterviewPrint,
} from "@/modules/admissions";
import { recordDocumentAccess } from "@/modules/audit";
import {
  type DailyEvolutionPrint,
  listDailyEvolutionPrints,
} from "@/modules/daily-evolutions";
import { type EpicrisisPrint, listEpicrisisPrints } from "@/modules/epicrises";
import {
  type EvaluationPrint,
  findCamEvaluationPrint,
  findPhysicalEvaluationPrint,
} from "@/modules/evaluations";
import type { GuestPrint } from "@/modules/guests";

export type ClinicalFolder = {
  guest: GuestPrint;
  interview: AdmissionInterviewPrint | null;
  dailyEvolutions: DailyEvolutionPrint[];
  camEvaluation: EvaluationPrint | null;
  physicalEvaluation: EvaluationPrint | null;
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
  const [
    interview,
    dailyEvolutions,
    camEvaluation,
    physicalEvaluation,
    epicrises,
  ] = await Promise.all([
    findLinkedInterview(access, guest.guest.admissionInterviewId),
    listDailyEvolutionPrints(guestId),
    findCamEvaluationPrint(guestId),
    findPhysicalEvaluationPrint(guestId),
    listEpicrisisPrints(guestId),
  ]);
  return {
    guest,
    interview,
    dailyEvolutions,
    camEvaluation,
    physicalEvaluation,
    epicrises,
    generatedAt,
    generatedByName,
  };
}

export const FOLDER_PRINTED_ACTION = "guest.folder_printed";

export type FolderPrintSummary = { pageCount: number };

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
