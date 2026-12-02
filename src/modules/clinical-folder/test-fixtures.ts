import { sql } from "drizzle-orm";

import { getDatabase } from "@/platform/database/client";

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
