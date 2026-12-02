import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { getDatabase } from "@/platform/database/client";
import { createAttachmentUploadUrl } from "@/platform/object-storage";

const UPLOAD_LINK_SECONDS = 60;

type Annulment = { annulledByUserId: string; reason: string };

async function findSeededOptionId(
  catalog: string,
  label: string,
): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`select id from catalog_options where catalog = ${catalog} and label = ${label}`,
  );
  const [option] = result.rows;
  if (!option) {
    throw new Error(`No existe la opción sembrada ${label}.`);
  }
  return option.id;
}

export async function insertFictitiousInterviewId(
  annulment: Annulment | null = null,
): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into admission_interviews (
          interview_date, guest_first_name, guest_last_name, guest_birth_date,
          guest_dni, guest_address, information_awareness_option_id,
          religion_option_id, ecog_score_option_id, interviewee_full_name,
          oncological_treatment_option_id, annulled_at, annulled_by_user_id,
          annulment_reason
        ) values (
          '2026-11-10', 'José María', 'Núñez', '1950-01-01', '11222333',
          'Calle Ficticia 123',
          ${await findSeededOptionId("information_awareness", "Total, conoce el diagnóstico y el pronóstico")},
          ${await findSeededOptionId("religion", "Ninguna")},
          ${await findSeededOptionId("ecog_score", "Asintomático, actividad normal")},
          'Familiar Ficticio',
          ${await findSeededOptionId("oncological_treatment", "No recibirá")},
          ${annulment ? new Date("2026-11-15T13:00:00Z") : null},
          ${annulment?.annulledByUserId ?? null},
          ${annulment?.reason ?? null}
        )
        returning id`,
  );
  const [interview] = result.rows;
  if (!interview) {
    throw new Error("No se creó la entrevista de prueba.");
  }
  return interview.id;
}

export async function insertFictitiousGuestId({
  admissionInterviewId = null,
  annulment = null,
}: {
  admissionInterviewId?: string | null;
  annulment?: Annulment | null;
} = {}): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin, admission_interview_id,
          annulled_at, annulled_by_user_id, annulment_reason
        ) values (
          42, '2026-11-12', 'José María', 'Núñez', '1950-01-01', '11222333',
          'Calle Ficticia 123',
          ${admissionInterviewId ? "admission" : "manual"},
          ${admissionInterviewId},
          ${annulment ? new Date("2026-11-16T13:00:00Z") : null},
          ${annulment?.annulledByUserId ?? null},
          ${annulment?.reason ?? null}
        )
        returning id`,
  );
  const [guest] = result.rows;
  if (!guest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  return guest.id;
}

export async function insertFictitiousPhysicalEvaluationId(
  guestId: string,
): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into physical_admission_evaluations (
          guest_id, evaluation_date, pain_score, tiredness_score, nausea_score,
          depression_score, anxiety_score, drowsiness_score, appetite_score,
          dyspnea_score, sleep_difficulty_score, wellbeing_score,
          has_pressure_ulcers, has_edemas, has_ostomies
        ) values (
          ${guestId}, '2026-11-12', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
          false, false, false
        )
        returning id`,
  );
  const [evaluation] = result.rows;
  if (!evaluation) {
    throw new Error("No se creó la evaluación física de prueba.");
  }
  return evaluation.id;
}

export async function storeFictitiousFile(
  bytes: Uint8Array,
  contentType: string,
): Promise<string> {
  const objectKey = `pruebas/${randomUUID()}`;
  const uploadUrl = await createAttachmentUploadUrl({
    objectKey,
    contentType,
    sizeBytes: bytes.byteLength,
    expiresInSeconds: UPLOAD_LINK_SECONDS,
  });
  const upload = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: new Blob([new Uint8Array(bytes)]),
  });
  if (!upload.ok) {
    throw new Error(`El almacenamiento rechazó la carga (${upload.status}).`);
  }
  return objectKey;
}

export type FictitiousAttachment = {
  target: { admissionInterviewId: string } | { physicalEvaluationId: string };
  fileName: string;
  contentType: string;
  sizeBytes: number;
  objectKey?: string;
  minutesAgo?: number;
  isRemoved?: boolean;
};

// Sin objectKey propio, el adjunto apunta a un archivo que no está en el almacenamiento.
export async function insertFictitiousAttachment({
  target,
  fileName,
  contentType,
  sizeBytes,
  objectKey = `pruebas/faltante-${randomUUID()}`,
  minutesAgo = 0,
  isRemoved = false,
}: FictitiousAttachment): Promise<void> {
  const admissionInterviewId =
    "admissionInterviewId" in target ? target.admissionInterviewId : null;
  const physicalEvaluationId =
    "physicalEvaluationId" in target ? target.physicalEvaluationId : null;
  await getDatabase().execute(
    sql`insert into attachments (
          object_key, file_name, content_type, size_bytes,
          admission_interview_id, physical_evaluation_id, uploaded_at,
          removed_at
        ) values (
          ${objectKey}, ${fileName}, ${contentType}, ${sizeBytes},
          ${admissionInterviewId}, ${physicalEvaluationId},
          now() - make_interval(mins => ${minutesAgo}),
          ${isRemoved ? sql`now()` : null}
        )`,
  );
}
