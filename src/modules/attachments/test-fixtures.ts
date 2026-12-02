import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";

import { createFirstSuperUser } from "@/modules/access";
import { getDatabase } from "@/platform/database/client";

import { attachments } from "./tables";

const FICTITIOUS_ACTOR = {
  name: "Ana Prueba",
  email: "ana.prueba@hospicare.test",
  password: "clave-de-prueba-larga",
};

export type AttachmentInsert = typeof attachments.$inferInsert;

async function executeForId(
  query: ReturnType<typeof sql>,
  description: string,
): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(query);
  const [row] = result.rows;
  if (!row) {
    throw new Error(`No se creó ${description} de prueba.`);
  }
  return row.id;
}

export async function createActorUserId(): Promise<string> {
  await createFirstSuperUser(FICTITIOUS_ACTOR);
  return executeForId(
    sql`select id from users where email = ${FICTITIOUS_ACTOR.email}`,
    "el usuario",
  );
}

async function findSeededOptionId(
  catalog: string,
  label: string,
): Promise<string> {
  return executeForId(
    sql`select id from catalog_options where catalog = ${catalog} and label = ${label}`,
    `la opción ${label}`,
  );
}

export async function insertFictitiousInterviewId(): Promise<string> {
  return executeForId(
    sql`insert into admission_interviews (
          interview_date, guest_first_name, guest_last_name, guest_birth_date,
          guest_dni, guest_address, information_awareness_option_id,
          religion_option_id, ecog_score_option_id, interviewee_full_name,
          oncological_treatment_option_id
        ) values (
          '2026-11-10', 'Persona', 'Ficticia', '1950-01-01', '11222333',
          'Calle Ficticia 123',
          ${await findSeededOptionId("information_awareness", "Total, conoce el diagnóstico y el pronóstico")},
          ${await findSeededOptionId("religion", "Ninguna")},
          ${await findSeededOptionId("ecog_score", "Asintomático, actividad normal")},
          'Familiar Ficticio',
          ${await findSeededOptionId("oncological_treatment", "No recibirá")}
        )
        returning id`,
    "la entrevista",
  );
}

export function insertFictitiousGuestOfInterview(
  interviewId: string,
): Promise<string> {
  return executeForId(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin, admission_interview_id
        ) values (
          1, '2026-11-12', 'Persona', 'Ficticia', '1950-01-01', '11222333',
          'Calle Ficticia 123', 'admission', ${interviewId}
        )
        returning id`,
    "el huésped",
  );
}

export async function annulFictitiousInterview(
  interviewId: string,
): Promise<void> {
  await getDatabase().execute(
    sql`update admission_interviews
        set annulled_at = now(), annulment_reason = 'Cargada por error en una prueba'
        where id = ${interviewId}`,
  );
}

export async function insertFictitiousGuestWithPhysicalEvaluation(): Promise<{
  guestId: string;
  evaluationId: string;
}> {
  const guestId = await executeForId(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin
        ) values (
          1, '2026-11-12', 'Persona', 'Ficticia', '1950-01-01', '11222333',
          'Calle Ficticia 123', 'manual'
        )
        returning id`,
    "el huésped",
  );
  const evaluationId = await executeForId(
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
    "la evaluación física",
  );
  return { guestId, evaluationId };
}

export async function insertFictitiousPhysicalEvaluationId(): Promise<string> {
  const { evaluationId } = await insertFictitiousGuestWithPhysicalEvaluation();
  return evaluationId;
}

export async function annulFictitiousGuest(guestId: string): Promise<void> {
  await getDatabase().execute(
    sql`update guests
        set annulled_at = now(), annulment_reason = 'Cargado por error en una prueba'
        where id = ${guestId}`,
  );
}

export function buildFictitiousAttachment(
  overrides: Partial<AttachmentInsert> = {},
): AttachmentInsert {
  return {
    objectKey: randomUUID(),
    fileName: "estudio-ficticio.pdf",
    contentType: "application/pdf",
    sizeBytes: 2048,
    ...overrides,
  };
}
