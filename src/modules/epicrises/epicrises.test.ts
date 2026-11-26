// @vitest-environment node

import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { createFirstSuperUser, PERMISSION_GROUPS } from "@/modules/access";
import { getDatabase, runInTransactionAs } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";

import { epicrises, epicrisisSedationMedications } from "./tables";

const CHECK_VIOLATION = { cause: { code: "23514" } };
const UNIQUE_VIOLATION = { cause: { code: "23505" } };
const FOREIGN_KEY_VIOLATION = { cause: { code: "23503" } };
const PERMISSION_DENIED = { cause: { code: "42501" } };

const DAY_IN_MILLISECONDS = 86_400_000;
const ANNULMENT_REASON = "Se emitió para el huésped equivocado.";

type EpicrisisInsert = typeof epicrises.$inferInsert;

type AuditEntry = {
  action: string;
  operation: string;
  resource: string;
  actor_user_id: string | null;
  previous_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
};

async function createActorUserId(): Promise<string> {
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

async function insertFictitiousGuestId(
  clinicalRecordNumber = 1,
): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin
        ) values (
          ${clinicalRecordNumber}, '2026-11-12', 'Persona', 'Ficticia',
          '1950-01-01', '11222333', 'Calle Ficticia 123', 'manual'
        )
        returning id`,
  );
  const [guest] = result.rows;
  if (!guest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  return guest.id;
}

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

function buildFictitiousEpicrisis(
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

async function insertEpicrisis(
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
  return epicrisis.id;
}

async function listAuditEntries(resourceId: string): Promise<AuditEntry[]> {
  const result = await getDatabase().execute<AuditEntry>(
    sql`select action, operation, resource, actor_user_id, previous_value, new_value
        from audit_log
        where resource_id = ${resourceId}
        order by id`,
  );
  return result.rows;
}

function closeGuestRecord(guestId: string, epicrisisId: string | null) {
  return getDatabase().execute(
    sql`update guests set active_epicrisis_id = ${epicrisisId} where id = ${guestId}`,
  );
}

describe("epicrisis: base", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-EPI-02: un huésped tiene a lo sumo una epicrisis activa", async () => {
    const guestId = await insertFictitiousGuestId();
    const firstEpicrisisId = await insertEpicrisis(guestId);

    await expect(insertEpicrisis(guestId)).rejects.toMatchObject(
      UNIQUE_VIOLATION,
    );

    await getDatabase()
      .update(epicrises)
      .set({ annulledAt: new Date(), annulmentReason: ANNULMENT_REASON })
      .where(eq(epicrises.id, firstEpicrisisId));

    await expect(insertEpicrisis(guestId)).resolves.toEqual(expect.any(String));
  });

  it("CA-15, RN-12: con motivo Alta no se guarda lugar de fallecimiento", async () => {
    const guestId = await insertFictitiousGuestId();

    await expect(
      insertEpicrisis(guestId, { reason: "discharge", deathPlace: "home" }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
  });

  it("RN-13: con motivo Fallecimiento exige el lugar, y con Otro, su detalle", async () => {
    const guestId = await insertFictitiousGuestId();

    await expect(
      insertEpicrisis(guestId, { reason: "death" }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
    await expect(
      insertEpicrisis(guestId, { reason: "death", deathPlace: "other" }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
    await expect(
      insertEpicrisis(guestId, {
        reason: "death",
        deathPlace: "hospice",
        deathPlaceDetail: "Habitación 3",
      }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
    await expect(
      insertEpicrisis(guestId, {
        reason: "death",
        deathPlace: "other",
        deathPlaceDetail: "Casa de una hija",
      }),
    ).resolves.toEqual(expect.any(String));
  });

  it.each<[string, Partial<EpicrisisInsert>]>([
    ["interconsulta sin especialista", { hasConsultation: true }],
    ["especialista sin interconsulta", { specialist: "Clínica médica" }],
    ["asistencia espiritual sin quién", { hasSpiritualAssistance: true }],
    ["asistencia psicológica sin quién", { hasPsychologicalAssistance: true }],
    [
      "opioide sin DEMO ni vía",
      { hasOpioidTreatment: true, opioidType: "Morfina" },
    ],
    ["vía de opioide sin tratamiento", { opioidRoute: "sc" }],
    ["enfermería permanente sin tiempo", { hasPermanentNursing: true }],
    ["detalle de sedación sin sedación", { sedationReasonOtherDetail: "Tos" }],
    [
      "obra social sin la copia de su etiqueta",
      { healthInsuranceLabel: "Obra social" },
    ],
  ])("RN-12 y RN-13: la base rechaza %s", async (_case, overrides) => {
    const guestId = await insertFictitiousGuestId();

    await expect(insertEpicrisis(guestId, overrides)).rejects.toMatchObject(
      CHECK_VIOLATION,
    );
  });

  it("RN-13: con tratamiento opioide completo guarda tipo, DEMO y vía", async () => {
    const guestId = await insertFictitiousGuestId();

    await expect(
      insertEpicrisis(guestId, {
        hasOpioidTreatment: true,
        opioidType: "Morfina",
        opioidDemo: "30 mg",
        opioidRoute: "sc",
      }),
    ).resolves.toEqual(expect.any(String));
  });

  it.each<[string, Partial<EpicrisisInsert>]>([
    [
      "un fin anterior al inicio",
      { careEndDate: "2026-11-11", followUpDays: -1 },
    ],
    ["días que no coinciden con las fechas", { followUpDays: 9 }],
    ["una edad que no corresponde a la fecha de fin", { guestAge: 75 }],
    ["un DNI sin normalizar", { guestDni: "01122233" }],
  ])("RF-EPI-04, RF-EPI-05: la base rechaza %s", async (_case, overrides) => {
    const guestId = await insertFictitiousGuestId();

    await expect(insertEpicrisis(guestId, overrides)).rejects.toMatchObject(
      CHECK_VIOLATION,
    );
  });

  it("RF-EPI-05: el mismo día cuenta 0 días de seguimiento", async () => {
    const guestId = await insertFictitiousGuestId();

    await expect(
      insertEpicrisis(guestId, {
        careStartDate: "2026-11-20",
        careEndDate: "2026-11-20",
        followUpDays: 0,
      }),
    ).resolves.toEqual(expect.any(String));
  });

  it.each<[string, Partial<EpicrisisInsert>]>([
    ["un comentario de más de 2000 caracteres", { comment: "a".repeat(2001) }],
    [
      "un especialista de más de 200 caracteres",
      { hasConsultation: true, specialist: "a".repeat(201) },
    ],
  ])("Campos de epicrisis: la base rechaza %s", async (_case, overrides) => {
    const guestId = await insertFictitiousGuestId();

    await expect(insertEpicrisis(guestId, overrides)).rejects.toMatchObject(
      CHECK_VIOLATION,
    );
  });

  it("RF-EPI-09, RN-04: la anulación exige fecha y motivo de 10 a 500 caracteres", async () => {
    const guestId = await insertFictitiousGuestId();

    await expect(
      insertEpicrisis(guestId, { annulledAt: new Date() }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
    await expect(
      insertEpicrisis(guestId, {
        annulledAt: new Date(),
        annulmentReason: "Error",
      }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
  });

  it("RN-04: la aplicación no puede borrar epicrisis físicamente", async () => {
    const guestId = await insertFictitiousGuestId();
    await insertEpicrisis(guestId);

    await expect(
      getDatabase().execute(sql`delete from epicrises`),
    ).rejects.toMatchObject(PERMISSION_DENIED);
  });

  it("RN-20, R-02: registra emisión, edición y anulación con responsable y valores anterior y nuevo", async () => {
    const actorUserId = await createActorUserId();
    const guestId = await insertFictitiousGuestId();

    const [emitted] = await runInTransactionAs(actorUserId, (transaction) =>
      transaction
        .insert(epicrises)
        .values(buildFictitiousEpicrisis(guestId))
        .returning({ id: epicrises.id }),
    );
    if (!emitted) {
      throw new Error("No se emitió la epicrisis de prueba.");
    }
    const epicrisisId = emitted.id;
    await runInTransactionAs(actorUserId, (transaction) =>
      transaction
        .update(epicrises)
        .set({ comment: "Se fue con su familia." })
        .where(eq(epicrises.id, epicrisisId)),
    );
    await runInTransactionAs(actorUserId, (transaction) =>
      transaction
        .update(epicrises)
        .set({ annulledAt: new Date(), annulmentReason: ANNULMENT_REASON })
        .where(eq(epicrises.id, epicrisisId)),
    );

    const entries = await listAuditEntries(epicrisisId);
    expect(entries).toMatchObject([
      {
        action: "epicrisis.created",
        operation: "create",
        resource: "epicrisis",
        actor_user_id: actorUserId,
        previous_value: null,
      },
      {
        action: "epicrisis.updated",
        operation: "update",
        actor_user_id: actorUserId,
        previous_value: { comment: null },
        new_value: { comment: "Se fue con su familia." },
      },
      {
        action: "epicrisis.annulled",
        operation: "delete",
        actor_user_id: actorUserId,
        previous_value: { annulment_reason: null },
        new_value: { annulment_reason: ANNULMENT_REASON },
      },
    ]);
  });

  it("RN-20, 14.3: registra la medicación de sedación bajo la epicrisis, con copia de su etiqueta", async () => {
    const actorUserId = await createActorUserId();
    const guestId = await insertFictitiousGuestId();
    const epicrisisId = await insertEpicrisis(guestId, { hasSedation: true });
    const midazolamId = await findSeededOptionId(
      "epicrisis_sedation_medication",
      "Midazolam",
    );

    await runInTransactionAs(actorUserId, (transaction) =>
      transaction.insert(epicrisisSedationMedications).values({
        epicrisisId,
        optionId: midazolamId,
        optionLabel: "Midazolam",
      }),
    );

    const entries = await listAuditEntries(epicrisisId);
    expect(entries.at(-1)).toMatchObject({
      action: "epicrisis_sedation_medication.created",
      resource: "epicrisis_sedation_medication",
      actor_user_id: actorUserId,
      new_value: { option_id: midazolamId, option_label: "Midazolam" },
    });
  });

  it("RN-05, 15.5: el cierre del huésped solo apunta a una epicrisis de ese huésped", async () => {
    const guestId = await insertFictitiousGuestId(1);
    const otherGuestId = await insertFictitiousGuestId(2);
    const otherEpicrisisId = await insertEpicrisis(otherGuestId);

    await expect(
      closeGuestRecord(guestId, otherEpicrisisId),
    ).rejects.toMatchObject(FOREIGN_KEY_VIOLATION);
  });

  it("RN-20, 15.5: cerrar y reabrir el registro no agrega entradas del huésped", async () => {
    const actorUserId = await createActorUserId();
    const guestId = await insertFictitiousGuestId();
    const epicrisisId = await insertEpicrisis(guestId);
    const entriesBefore = await listAuditEntries(guestId);

    await runInTransactionAs(actorUserId, () =>
      closeGuestRecord(guestId, epicrisisId),
    );
    await runInTransactionAs(actorUserId, () =>
      closeGuestRecord(guestId, null),
    );

    await expect(listAuditEntries(guestId)).resolves.toEqual(entriesBefore);
  });

  it("RN-20: un cambio de datos del huésped cerrado se sigue registrando", async () => {
    const actorUserId = await createActorUserId();
    const guestId = await insertFictitiousGuestId();
    const epicrisisId = await insertEpicrisis(guestId);
    await closeGuestRecord(guestId, epicrisisId);

    await runInTransactionAs(actorUserId, (transaction) =>
      transaction.execute(
        sql`update guests set address = 'Otra Calle 456' where id = ${guestId}`,
      ),
    );

    const entries = await listAuditEntries(guestId);
    expect(entries.at(-1)).toMatchObject({
      action: "guest.updated",
      previous_value: { address: "Calle Ficticia 123" },
      new_value: { address: "Otra Calle 456" },
    });
  });

  it("RF-CFG-01: siembra la ventana de edición de epicrisis en 24 horas y rechaza valores fuera de rango", async () => {
    const seeded = await getDatabase().execute<{ value: unknown }>(
      sql`select value from system_settings where key = 'epicrisis_edit_window'`,
    );
    expect(seeded.rows).toEqual([
      { value: { mode: "duration", amount: 24, unit: "hours" } },
    ]);

    await expect(
      getDatabase().execute(
        sql`update system_settings set value = '{"mode": "duration", "amount": 31, "unit": "days"}'::jsonb
            where key = 'epicrisis_edit_window'`,
      ),
    ).rejects.toMatchObject(CHECK_VIOLATION);
  });

  it("Campos de epicrisis: el motivo de sedación Otro se reconoce por su clave de sistema", async () => {
    const result = await getDatabase().execute<{ system_key: string | null }>(
      sql`select system_key from catalog_options
          where catalog = 'epicrisis_sedation_reason' and label = 'Otro'`,
    );

    expect(result.rows).toEqual([
      { system_key: "epicrisis_sedation_reason_other" },
    ]);
  });

  it("RF-ROL-08: declara los permisos de epicrisis", () => {
    const epicrisesGroup = PERMISSION_GROUPS.find(
      (group) => group.key === "epicrises",
    );

    expect(
      epicrisesGroup?.permissions.map((permission) => permission.key),
    ).toEqual([
      "epicrises.records.view",
      "epicrises.records.create",
      "epicrises.records.update",
      "epicrises.records.annul",
    ]);
  });
});
