import { sql } from "drizzle-orm";

import { createFirstSuperUser } from "@/modules/access";
import { getDatabase } from "@/platform/database/client";

import { epicrises } from "./tables";

const DAY_IN_MILLISECONDS = 86_400_000;

export type EpicrisisInsert = typeof epicrises.$inferInsert;

export async function createActorUserId(): Promise<string> {
  const email = "ana.prueba@hospicare.test";
  await createFirstSuperUser({
    name: "Ana Prueba",
    email,
    password: "clave-de-prueba-larga",
  });
  const result = await getDatabase().execute<{ id: string }>(
    sql`select id from users where email = ${email}`,
  );
  const [actor] = result.rows;
  if (!actor) {
    throw new Error("No se creó el usuario de prueba.");
  }
  return actor.id;
}

export async function insertFictitiousGuestId(
  clinicalRecordNumber = 1,
  identity: { firstName: string; lastName: string; dni: string } = {
    firstName: "Persona",
    lastName: "Ficticia",
    dni: "11222333",
  },
): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin
        ) values (
          ${clinicalRecordNumber}, '2026-11-12', ${identity.firstName},
          ${identity.lastName}, '1950-01-01', ${identity.dni},
          'Calle Ficticia 123', 'manual'
        )
        returning id`,
  );
  const [guest] = result.rows;
  if (!guest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  return guest.id;
}

export async function findSeededOptionId(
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

export function buildFictitiousEpicrisis(
  guestId: string,
  overrides: Partial<EpicrisisInsert> = {},
): EpicrisisInsert {
  return {
    guestId,
    guestFirstName: "Persona",
    guestLastName: "Ficticia",
    guestDni: "11222333",
    guestBirthDate: "1950-01-01",
    guestAge: 76,
    reason: "discharge",
    careStartDate: "2026-11-12",
    careEndDate: "2026-11-20",
    followUpDays: 8,
    diagnosisAwareness: "aware",
    hasLostFollowUp: false,
    hasConsultation: false,
    hasMultifamilyMeetings: false,
    hasFamilyMeeting: false,
    hasSpiritualAssistance: false,
    hasPsychologicalAssistance: false,
    hasOpioidTreatment: false,
    hasMedicalEmergency: false,
    hasHomeNursing: false,
    hasFamilyCare: false,
    hasPermanentNursing: false,
    hasOxygen: false,
    hasSecretionAspiration: false,
    hasOrthopedicBed: false,
    hasAirMattress: false,
    hydrationRoute: "oral",
    hasSedation: false,
    issuerName: "Ana Prueba",
    editableUntil: new Date(Date.now() + DAY_IN_MILLISECONDS),
    ...overrides,
  };
}

export async function insertEpicrisis(
  guestId: string,
  overrides: Partial<EpicrisisInsert> = {},
): Promise<string> {
  const [epicrisis] = await getDatabase()
    .insert(epicrises)
    .values(buildFictitiousEpicrisis(guestId, overrides))
    .returning({ id: epicrises.id });
  if (!epicrisis) {
    throw new Error("No se creó la epicrisis de prueba.");
  }
  // Como al emitir: una epicrisis activa cierra el registro del huésped.
  if (!overrides.annulledAt) {
    await getDatabase().execute(
      sql`update guests set active_epicrisis_id = ${epicrisis.id} where id = ${guestId}`,
    );
  }
  return epicrisis.id;
}
