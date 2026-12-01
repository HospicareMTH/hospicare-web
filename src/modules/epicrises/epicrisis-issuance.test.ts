// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getCurrentUser } from "@/modules/access";
import { getDatabase } from "@/platform/database/client";
import { getBusinessDate } from "@/platform/dates";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FICTITIOUS_SUPER_USER,
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";

import { issueEpicrisisAction } from "./actions";
import { type EpicrisisInput, epicrisisInputSchema } from "./schemas";
import { findEpicrisis, startEpicrisisIssuance } from "./service";
import { findSeededOptionId, insertFictitiousGuestId } from "./test-fixtures";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const HOUR_IN_MILLISECONDS = 3_600_000;
const TODAY = getBusinessDate(new Date());
const HOSPITALIZATION_DATE = "2026-11-12";

function buildValidInput(
  overrides: Partial<EpicrisisInput> = {},
): EpicrisisInput {
  return {
    reason: "discharge",
    deathPlace: "",
    deathPlaceDetail: "",
    careStartDate: HOSPITALIZATION_DATE,
    careEndDate: TODAY,
    healthInsuranceOptionId: "",
    oncologicalDisease: "",
    metastasis: "",
    nonOncologicalDisease: "",
    diagnosisAwareness: "aware",
    hasLostFollowUp: false,
    hasConsultation: false,
    specialist: "",
    hasMultifamilyMeetings: false,
    hasFamilyMeeting: false,
    coordinator: "",
    hasSpiritualAssistance: false,
    spiritualAssistant: "",
    hasPsychologicalAssistance: false,
    psychologicalAssistant: "",
    hasOpioidTreatment: false,
    opioidType: "",
    opioidDemo: "",
    opioidRoute: "",
    hasMedicalEmergency: false,
    hasHomeNursing: false,
    hasFamilyCare: false,
    hasPermanentNursing: false,
    permanentNursingTime: "",
    hasOxygen: false,
    hasSecretionAspiration: false,
    hasOrthopedicBed: false,
    hasAirMattress: false,
    hydrationRoute: "oral",
    hasSedation: false,
    sedationMedicationOptionIds: [],
    sedationReasonOptionIds: [],
    sedationReasonOtherDetail: "",
    comment: "",
    ...overrides,
  };
}

async function insertMetastasisLocationId(): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into catalog_options (catalog, label, sort_order)
        values ('metastasis_location', 'Hígado', 10)
        returning id`,
  );
  const [option] = result.rows;
  if (!option) {
    throw new Error("No se creó el lugar de metástasis de prueba.");
  }
  return option.id;
}

async function insertGuestFromInterview({
  isInterviewAnnulled,
}: {
  isInterviewAnnulled: boolean;
}): Promise<string> {
  const metastasisLocationId = await insertMetastasisLocationId();
  const interview = await getDatabase().execute<{ id: string }>(
    sql`insert into admission_interviews (
          interview_date, guest_first_name, guest_last_name, guest_birth_date,
          guest_dni, guest_address, information_awareness_option_id,
          religion_option_id, ecog_score_option_id, interviewee_full_name,
          oncological_treatment_option_id, tumor, has_metastasis,
          metastasis_location_option_id, non_oncological_disease,
          has_opioid_treatment, opioid, annulled_at, annulment_reason
        ) values (
          '2026-11-10', 'Persona', 'Ficticia', '1950-01-01', '11222333',
          'Calle Ficticia 123',
          ${await findSeededOptionId("information_awareness", "Total, conoce el diagnóstico y el pronóstico")},
          ${await findSeededOptionId("religion", "Ninguna")},
          ${await findSeededOptionId("ecog_score", "Asintomático, actividad normal")},
          'Familiar Ficticio',
          ${await findSeededOptionId("oncological_treatment", "No recibirá")},
          'Cáncer de pulmón', true, ${metastasisLocationId},
          'Insuficiencia cardíaca', true, 'Morfina',
          ${isInterviewAnnulled ? new Date().toISOString() : null},
          ${isInterviewAnnulled ? "Se cargó para otra persona." : null}
        )
        returning id`,
  );
  const [savedInterview] = interview.rows;
  if (!savedInterview) {
    throw new Error("No se creó la entrevista de prueba.");
  }
  const guest = await getDatabase().execute<{ id: string }>(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin, admission_interview_id,
          health_insurance_option_id
        ) values (
          1, ${HOSPITALIZATION_DATE}, 'Persona', 'Ficticia', '1950-01-01',
          '11222333', 'Calle Ficticia 123', 'admission', ${savedInterview.id},
          ${await findSeededOptionId("health_insurance", "OSDE")}
        )
        returning id`,
  );
  const [savedGuest] = guest.rows;
  if (!savedGuest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  return savedGuest.id;
}

function insertProfessionalWithLicense() {
  return getDatabase().execute(
    sql`insert into healthcare_professionals (full_name, license_number, email, is_active)
        values ('Ana Prueba', 'MN 12345', ${FICTITIOUS_SUPER_USER.email}, true)`,
  );
}

async function startForm(guestId: string) {
  const { access } = await getCurrentUser();
  const start = await startEpicrisisIssuance(access, guestId);
  if (start.status !== "form") {
    throw new Error(`Se esperaba el formulario y llegó ${start.status}.`);
  }
  return start.form;
}

async function readGuestClosure(guestId: string): Promise<string | null> {
  const result = await getDatabase().execute<{
    active_epicrisis_id: string | null;
  }>(sql`select active_epicrisis_id from guests where id = ${guestId}`);
  return result.rows[0]?.active_epicrisis_id ?? null;
}

async function listAuditActions(): Promise<string[]> {
  const result = await getDatabase().execute<{ action: string }>(
    sql`select action from audit_log
        where resource in ('epicrisis', 'guest', 'epicrisis_sedation_medication', 'epicrisis_sedation_reason')
          and action <> 'guest.created_manually'
        order by id`,
  );
  return result.rows.map(({ action }) => action);
}

describe("epicrisis: emisión", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-EPI-03: precarga la condición de la entrevista, la obra social, el inicio y el fin", async () => {
    await signInAsSuperUser();
    const guestId = await insertGuestFromInterview({
      isInterviewAnnulled: false,
    });

    const form = await startForm(guestId);

    expect(form.initialEpicrisis).toMatchObject({
      reason: "",
      careStartDate: HOSPITALIZATION_DATE,
      careEndDate: TODAY,
      healthInsuranceOptionId: await findSeededOptionId(
        "health_insurance",
        "OSDE",
      ),
      oncologicalDisease: "Cáncer de pulmón",
      metastasis: "Hígado",
      nonOncologicalDisease: "Insuficiencia cardíaca",
      hasOpioidTreatment: true,
      opioidType: "Morfina",
      diagnosisAwareness: "",
      hydrationRoute: "",
    });
    expect(form.editWindowLabel).toBe("24 horas");
  });

  it("R-21: no precarga desde una entrevista anulada", async () => {
    await signInAsSuperUser();
    const guestId = await insertGuestFromInterview({
      isInterviewAnnulled: true,
    });

    const form = await startForm(guestId);

    expect(form.initialEpicrisis).toMatchObject({
      oncologicalDisease: "",
      metastasis: "",
      nonOncologicalDisease: "",
      hasOpioidTreatment: false,
      opioidType: "",
    });
  });

  it("RF-EPI-02, RN-09, RF-DOC-01, RF-EPI-06: emite con la identidad, la firma y el límite, y cierra el registro", async () => {
    const actorUserId = await signInAsSuperUser();
    await insertProfessionalWithLicense();
    const guestId = await insertFictitiousGuestId();
    const osdeId = await findSeededOptionId("health_insurance", "OSDE");
    const midazolamId = await findSeededOptionId(
      "epicrisis_sedation_medication",
      "Midazolam",
    );
    const deliriumId = await findSeededOptionId(
      "epicrisis_sedation_reason",
      "Delirio",
    );

    const result = await issueEpicrisisAction(
      guestId,
      buildValidInput({
        healthInsuranceOptionId: osdeId,
        careEndDate: "2026-11-20",
        hasSedation: true,
        sedationMedicationOptionIds: [midazolamId],
        sedationReasonOptionIds: [deliriumId],
      }),
    );

    if (result.status !== "success") {
      throw new Error(`La emisión no se guardó: ${JSON.stringify(result)}`);
    }
    expect(result.wasIssued).toBe(true);
    const epicrisis = await findEpicrisis(result.epicrisisId);
    expect(epicrisis).toMatchObject({
      guestId,
      guestFirstName: "Persona",
      guestDni: "11222333",
      guestAge: 76,
      followUpDays: 8,
      healthInsuranceLabel: "OSDE",
      issuerName: "Ana Prueba",
      issuerLicenseNumber: "MN 12345",
      createdByUserId: actorUserId,
      status: "editable",
      sedation: { medicationLabels: ["Midazolam"], reasonLabels: ["Delirio"] },
    });
    expect(
      (epicrisis?.editableUntil.getTime() ?? 0) -
        (epicrisis?.createdAt.getTime() ?? 0),
    ).toBe(24 * HOUR_IN_MILLISECONDS);
    await expect(readGuestClosure(guestId)).resolves.toBe(result.epicrisisId);
    await expect(listAuditActions()).resolves.toEqual([
      "epicrisis.created",
      "epicrisis_sedation_medication.created",
      "epicrisis_sedation_reason.created",
    ]);
  });

  it("CA-13: con una epicrisis activa no emite otra y devuelve la existente, también si se emiten dos a la vez", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();

    const [first, second] = await Promise.all([
      issueEpicrisisAction(guestId, buildValidInput()),
      issueEpicrisisAction(guestId, buildValidInput()),
    ]);

    if (first.status !== "success" || second.status !== "success") {
      throw new Error("Las dos emisiones tenían que terminar bien.");
    }
    expect(first.epicrisisId).toBe(second.epicrisisId);
    expect([first.wasIssued, second.wasIssued].sort()).toEqual([false, true]);
    const { access } = await getCurrentUser();
    await expect(startEpicrisisIssuance(access, guestId)).resolves.toEqual({
      status: "existing",
      epicrisisId: first.epicrisisId,
    });
  });

  it("RN-13: exige motivo, conocimiento del diagnóstico, vía de hidratación y los datos que se habilitan", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();

    const result = await issueEpicrisisAction(
      guestId,
      buildValidInput({
        reason: "",
        diagnosisAwareness: "",
        hydrationRoute: "",
        hasConsultation: true,
        hasOpioidTreatment: true,
        hasSedation: true,
      }),
    );

    expect(result).toEqual({
      status: "invalid",
      fieldErrors: {
        reason: ["Elegí el motivo."],
        diagnosisAwareness: ["Elegí qué conoce del diagnóstico."],
        hydrationRoute: ["Elegí la vía de hidratación."],
        specialist: ["Escribí el especialista de la interconsulta."],
        opioidType: ["Escribí el tipo de opioide."],
        opioidDemo: ["Escribí la DEMO."],
        opioidRoute: ["Elegí la vía del opioide."],
        sedationMedicationOptionIds: ["Elegí al menos una medicación."],
        sedationReasonOptionIds: ["Elegí al menos un motivo de sedación."],
      },
    });
    await expect(readGuestClosure(guestId)).resolves.toBeNull();
  });

  it("CA-07, RN-02: rechaza un fin de atención futuro o anterior al inicio", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();

    await expect(
      issueEpicrisisAction(
        guestId,
        buildValidInput({ careEndDate: "2999-01-01" }),
      ),
    ).resolves.toMatchObject({
      status: "invalid",
      fieldErrors: {
        careEndDate: [
          "La fecha de fin de atención no puede ser posterior a hoy.",
        ],
      },
    });
    await expect(
      issueEpicrisisAction(
        guestId,
        buildValidInput({ careEndDate: "2026-11-01" }),
      ),
    ).resolves.toMatchObject({
      status: "invalid",
      fieldErrors: {
        careEndDate: ["El fin de atención no puede ser anterior al inicio."],
      },
    });
  });

  it("CA-15, RN-12: con motivo Alta no guarda lugar de fallecimiento ni datos que ya no se habilitan", () => {
    const parsed = epicrisisInputSchema.parse(
      buildValidInput({
        reason: "discharge",
        deathPlace: "other",
        deathPlaceDetail: "Casa de una hija",
        specialist: "Clínica médica",
        sedationMedicationOptionIds: ["00000000-0000-4000-8000-000000000001"],
      }),
    );

    expect(parsed).toMatchObject({
      deathPlace: null,
      deathPlaceDetail: null,
      specialist: null,
      sedationMedicationOptionIds: [],
    });
  });

  it("Campos de epicrisis: el motivo de sistema Otro exige detalle, y sin él el detalle se descarta", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const midazolamId = await findSeededOptionId(
      "epicrisis_sedation_medication",
      "Midazolam",
    );
    const otherReasonId = await findSeededOptionId(
      "epicrisis_sedation_reason",
      "Otro",
    );

    await expect(
      issueEpicrisisAction(
        guestId,
        buildValidInput({
          hasSedation: true,
          sedationMedicationOptionIds: [midazolamId],
          sedationReasonOptionIds: [otherReasonId],
        }),
      ),
    ).resolves.toEqual({
      status: "invalid",
      fieldErrors: {
        sedationReasonOtherDetail: ["Escribí el detalle del otro motivo."],
      },
    });
  });

  it("RF-CAT-07: rechaza una obra social inactiva que el huésped no tenía", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const osdeId = await findSeededOptionId("health_insurance", "OSDE");
    await getDatabase().execute(
      sql`update catalog_options set is_active = false where id = ${osdeId}`,
    );

    const result = await issueEpicrisisAction(
      guestId,
      buildValidInput({ healthInsuranceOptionId: osdeId }),
    );

    expect(result.status).toBe("invalid");
    await expect(readGuestClosure(guestId)).resolves.toBeNull();
  });

  it("RF-HUE-06: no emite para un huésped anulado", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await getDatabase().execute(
      sql`update guests set annulled_at = now(), annulment_reason = 'Se cargó por error.'
          where id = ${guestId}`,
    );

    await expect(
      issueEpicrisisAction(guestId, buildValidInput()),
    ).resolves.toEqual({
      status: "rejected",
      message: "Este huésped está anulado y ya no se puede modificar.",
    });
  });

  it("CA-03, RF-ROL-08: sin permiso de emitir el servidor rechaza sin cambiar datos", async () => {
    await signInAsSuperUser();
    await restrictSignedInUserTo(["epicrises.records.view"]);
    const guestId = await insertFictitiousGuestId();

    await expect(
      issueEpicrisisAction(guestId, buildValidInput()),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    await expect(readGuestClosure(guestId)).resolves.toBeNull();
  });
});
