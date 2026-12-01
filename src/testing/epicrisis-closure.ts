import { sql } from "drizzle-orm";

import { getDatabase } from "@/platform/database/client";

const ANNULMENT_REASON = "Emitida por error en una prueba";

// Inserta una epicrisis ficticia del huésped con los mismos datos que cualquier emisión de prueba.
async function insertFictitiousEpicrisis(
  guestId: string,
  annulledByUserId: string | null,
): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into epicrises (
          guest_id, guest_first_name, guest_last_name, guest_dni,
          guest_birth_date, guest_age, reason, care_start_date, care_end_date,
          follow_up_days, diagnosis_awareness, has_lost_follow_up,
          has_consultation, has_multifamily_meetings, has_family_meeting,
          has_spiritual_assistance, has_psychological_assistance,
          has_opioid_treatment, has_medical_emergency, has_home_nursing,
          has_family_care, has_permanent_nursing, has_oxygen,
          has_secretion_aspiration, has_orthopedic_bed, has_air_mattress,
          hydration_route, has_sedation, issuer_name, editable_until,
          annulled_at, annulled_by_user_id, annulment_reason
        )
        select
          id, first_name, last_name, dni, birth_date,
          date_part('year', age(date '2026-11-20', birth_date)),
          'discharge', date '2026-11-12', date '2026-11-20', 8, 'aware',
          false, false, false, false, false, false, false, false, false,
          false, false, false, false, false, false,
          'oral', false, 'Ana Prueba', now() + interval '1 day',
          case when ${annulledByUserId}::text is null then null else now() end,
          ${annulledByUserId},
          case when ${annulledByUserId}::text is null then null else ${ANNULMENT_REASON} end
        from guests where id = ${guestId}
        returning id`,
  );
  const [epicrisis] = result.rows;
  if (!epicrisis) {
    throw new Error("No se creó la epicrisis de prueba.");
  }
  return epicrisis.id;
}

// RN-05: como al emitir, la epicrisis activa cierra el registro del huésped.
export async function closeGuestWithEpicrisis(guestId: string): Promise<void> {
  const epicrisisId = await insertFictitiousEpicrisis(guestId, null);
  await getDatabase().execute(
    sql`update guests set active_epicrisis_id = ${epicrisisId} where id = ${guestId}`,
  );
}

// RN-06: una epicrisis anulada deja el registro del huésped abierto.
export async function insertAnnulledEpicrisis(
  guestId: string,
  annulledByUserId: string,
): Promise<void> {
  await insertFictitiousEpicrisis(guestId, annulledByUserId);
}
