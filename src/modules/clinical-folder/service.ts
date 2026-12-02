import type { UserAccess } from "@/modules/access";
import {
  type AdmissionInterviewPrint,
  findAdmissionInterviewPrint,
} from "@/modules/admissions";
import { recordDocumentAccess } from "@/modules/audit";
import type { GuestPrint } from "@/modules/guests";

export type ClinicalFolder = {
  guest: GuestPrint;
  interview: AdmissionInterviewPrint | null;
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
  return {
    guest,
    interview: await findLinkedInterview(
      access,
      guest.guest.admissionInterviewId,
    ),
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
