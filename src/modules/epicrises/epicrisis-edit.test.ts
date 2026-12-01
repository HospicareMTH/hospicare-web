// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getCurrentUser } from "@/modules/access";
import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import { getBusinessDate } from "@/platform/dates";
import {
  FICTITIOUS_SUPER_USER,
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";

import { issueEpicrisisAction, updateEpicrisisAction } from "./actions";
import type { EpicrisisInput } from "./schemas";
import {
  EPICRISIS_REJECTION_MESSAGES,
  type EpicrisisEditForm,
  findEpicrisis,
  findEpicrisisEditBlock,
  findEpicrisisToEdit,
} from "./service";
import {
  findSeededOptionId,
  insertEpicrisis,
  insertFictitiousGuestId,
} from "./test-fixtures";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const DAY_IN_MILLISECONDS = 86_400_000;
const HOSPITALIZATION_DATE = "2026-11-12";
const ANNULMENT_REASON = "Se emitió para otra persona.";

function buildValidInput(
  overrides: Partial<EpicrisisInput> = {},
): EpicrisisInput {
  return {
    reason: "discharge",
    deathPlace: "",
    deathPlaceDetail: "",
    careStartDate: HOSPITALIZATION_DATE,
    careEndDate: "2026-11-20",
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

async function issue(
  guestId: string,
  overrides: Partial<EpicrisisInput> = {},
): Promise<string> {
  const result = await issueEpicrisisAction(
    guestId,
    buildValidInput(overrides),
  );
  if (result.status !== "success") {
    throw new Error(`La emisión no se guardó: ${JSON.stringify(result)}`);
  }
  return result.epicrisisId;
}

async function loadEditForm(epicrisisId: string): Promise<EpicrisisEditForm> {
  const { access } = await getCurrentUser();
  const start = await findEpicrisisToEdit(access, epicrisisId);
  if (start?.status !== "form") {
    throw new Error("Se esperaba el formulario de edición.");
  }
  return start.form;
}

async function loadView(epicrisisId: string) {
  const view = await findEpicrisis(epicrisisId);
  if (!view) {
    throw new Error("No se encontró la epicrisis de prueba.");
  }
  return view;
}

function save(form: EpicrisisEditForm, changes: Partial<EpicrisisInput>) {
  return updateEpicrisisAction(form.epicrisisId, form.version, {
    ...form.initialEpicrisis,
    ...changes,
  });
}

type AuditEntry = {
  action: string;
  previous_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
};

async function listAuditEntries(epicrisisId: string): Promise<AuditEntry[]> {
  const result = await getDatabase().execute<AuditEntry>(
    sql`select action, previous_value, new_value from audit_log
        where resource_id = ${epicrisisId} order by id`,
  );
  return result.rows;
}

async function listAuditActions(epicrisisId: string): Promise<string[]> {
  return (await listAuditEntries(epicrisisId)).map(({ action }) => action);
}

async function createOtherUserId(): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into users (id, name, email, email_verified)
        values ('usuario-de-prueba-2', 'Otra Persona', 'otra.persona@hospicare.test', true)
        returning id`,
  );
  const [user] = result.rows;
  if (!user) {
    throw new Error("No se creó el otro usuario de prueba.");
  }
  return user.id;
}

function deactivateOption(optionId: string) {
  return getDatabase().execute(
    sql`update catalog_options set is_active = false where id = ${optionId}`,
  );
}

function renameOption(optionId: string, label: string) {
  return getDatabase().execute(
    sql`update catalog_options set label = ${label} where id = ${optionId}`,
  );
}

describe("epicrisis: edición", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-EPI-08, RF-EPI-04, RF-EPI-05, RN-09: quien la emitió la corrige; edad y días se recalculan, identidad y firma no cambian", async () => {
    const actorUserId = await signInAsSuperUser();
    await getDatabase().execute(
      sql`insert into healthcare_professionals (full_name, license_number, email, is_active)
          values ('Ana Prueba', 'MN 12345', ${FICTITIOUS_SUPER_USER.email}, true)`,
    );
    const guestId = await insertFictitiousGuestId();
    const epicrisisId = await issue(guestId);
    await getDatabase().execute(
      sql`update guests set first_name = 'Nombre Nuevo' where id = ${guestId}`,
    );
    await getDatabase().execute(
      sql`update healthcare_professionals set license_number = 'MN 99999'`,
    );
    const form = await loadEditForm(epicrisisId);

    await expect(
      save(form, {
        careStartDate: "2025-12-01",
        careEndDate: "2025-12-31",
        comment: "Se fue con su familia.",
      }),
    ).resolves.toEqual({ status: "success" });

    const view = await loadView(epicrisisId);
    expect(view).toMatchObject({
      guestFirstName: "Persona",
      guestAge: 75,
      followUpDays: 30,
      comment: "Se fue con su familia.",
      issuerName: "Ana Prueba",
      issuerLicenseNumber: "MN 12345",
      createdByUserId: actorUserId,
      lastUpdate: { actorName: "Ana Prueba" },
    });
    const entries = await listAuditEntries(epicrisisId);
    expect(entries.at(-1)).toMatchObject({
      action: "epicrisis.updated",
      previous_value: {
        guest_age: 76,
        follow_up_days: 8,
        care_end_date: "2026-11-20",
        comment: null,
      },
      new_value: {
        guest_age: 75,
        follow_up_days: 30,
        care_end_date: "2025-12-31",
        comment: "Se fue con su familia.",
      },
    });
    expect(entries.at(-1)?.new_value).toMatchObject({
      guest_first_name: "Persona",
    });
  });

  it("RF-EPI-11: con datos para corregir no guarda y devuelve el campo observado", async () => {
    await signInAsSuperUser();
    const epicrisisId = await issue(await insertFictitiousGuestId());
    const form = await loadEditForm(epicrisisId);

    await expect(
      save(form, { hasConsultation: true, specialist: "" }),
    ).resolves.toEqual({
      status: "invalid",
      fieldErrors: {
        specialist: ["Escribí el especialista de la interconsulta."],
      },
    });
    await expect(listAuditActions(epicrisisId)).resolves.toEqual([
      "epicrisis.created",
    ]);
  });

  it("RF-EPI-08: solo quien la emitió puede modificarla", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const epicrisisId = await insertEpicrisis(guestId, {
      createdByUserId: await createOtherUserId(),
    });
    const { access } = await getCurrentUser();

    await expect(findEpicrisisToEdit(access, epicrisisId)).resolves.toEqual({
      status: "locked",
      epicrisisId,
      message: EPICRISIS_REJECTION_MESSAGES.notIssuer,
    });
    expect(findEpicrisisEditBlock(access, await loadView(epicrisisId))).toBe(
      "notIssuer",
    );
    await expect(
      updateEpicrisisAction(
        epicrisisId,
        new Date().toISOString(),
        buildValidInput(),
      ),
    ).resolves.toEqual({
      status: "rejected",
      message: EPICRISIS_REJECTION_MESSAGES.notIssuer,
    });
    await expect(listAuditActions(epicrisisId)).resolves.toEqual([
      "epicrisis.created",
    ]);
  });

  it("RF-EPI-08, R-15: pasado el límite ya no se puede modificar", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const now = Date.now();
    const epicrisisId = await insertEpicrisis(guestId, {
      createdByUserId: actorUserId,
      createdAt: new Date(now - 2 * DAY_IN_MILLISECONDS),
      updatedAt: new Date(now - 2 * DAY_IN_MILLISECONDS),
      editableUntil: new Date(now - DAY_IN_MILLISECONDS),
    });
    const { access } = await getCurrentUser();
    const view = await loadView(epicrisisId);

    expect(findEpicrisisEditBlock(access, view)).toBe("outOfWindow");
    await expect(
      updateEpicrisisAction(
        epicrisisId,
        view.updatedAt.toISOString(),
        buildValidInput(),
      ),
    ).resolves.toEqual({
      status: "rejected",
      message: EPICRISIS_REJECTION_MESSAGES.outOfWindow,
    });
  });

  it("RN-07: con bloqueo inmediato queda firme apenas se emite", async () => {
    await signInAsSuperUser();
    await getDatabase().execute(
      sql`update system_settings set value = '{"mode": "immediate"}'
          where key = 'epicrisis_edit_window'`,
    );
    const epicrisisId = await issue(await insertFictitiousGuestId());
    const { access } = await getCurrentUser();

    await expect(findEpicrisisToEdit(access, epicrisisId)).resolves.toEqual({
      status: "locked",
      epicrisisId,
      message: EPICRISIS_REJECTION_MESSAGES.outOfWindow,
    });
  });

  it("RF-EPI-08, RN-04: una epicrisis anulada no se modifica", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const epicrisisId = await insertEpicrisis(guestId, {
      createdByUserId: actorUserId,
      annulledAt: new Date(),
      annulledByUserId: actorUserId,
      annulmentReason: ANNULMENT_REASON,
    });
    const view = await loadView(epicrisisId);

    await expect(
      updateEpicrisisAction(
        epicrisisId,
        view.updatedAt.toISOString(),
        buildValidInput(),
      ),
    ).resolves.toEqual({
      status: "rejected",
      message: EPICRISIS_REJECTION_MESSAGES.annulled,
    });
  });

  it("RF-EPI-08: con una versión vieja no pisa los cambios guardados", async () => {
    await signInAsSuperUser();
    const epicrisisId = await issue(await insertFictitiousGuestId());
    const form = await loadEditForm(epicrisisId);
    await expect(save(form, { comment: "Primera versión." })).resolves.toEqual({
      status: "success",
    });

    await expect(save(form, { comment: "Segunda versión." })).resolves.toEqual({
      status: "rejected",
      message: EPICRISIS_REJECTION_MESSAGES.changedMeanwhile,
    });
    await expect(loadView(epicrisisId)).resolves.toMatchObject({
      comment: "Primera versión.",
    });
  });

  it("RF-CAT-07, 14.3: la obra social desactivada que ya estaba elegida se conserva con su etiqueta; una nueva inactiva se rechaza", async () => {
    await signInAsSuperUser();
    const osdeId = await findSeededOptionId("health_insurance", "OSDE");
    const galenoId = await findSeededOptionId("health_insurance", "Galeno");
    const epicrisisId = await issue(await insertFictitiousGuestId(), {
      healthInsuranceOptionId: osdeId,
    });
    await deactivateOption(osdeId);
    await renameOption(osdeId, "OSDE renombrada");
    await deactivateOption(galenoId);
    const form = await loadEditForm(epicrisisId);

    await expect(
      save(form, { comment: "Sin cambios de cobertura." }),
    ).resolves.toEqual({ status: "success" });
    await expect(loadView(epicrisisId)).resolves.toMatchObject({
      healthInsuranceOptionId: osdeId,
      healthInsuranceLabel: "OSDE",
    });

    const result = await save(await loadEditForm(epicrisisId), {
      healthInsuranceOptionId: galenoId,
    });
    expect(result).toMatchObject({
      status: "invalid",
      fieldErrors: { healthInsuranceOptionId: [expect.any(String)] },
    });
  });

  it("14.3: la sedación cambia por diferencia y conserva las etiquetas guardadas", async () => {
    await signInAsSuperUser();
    const midazolamId = await findSeededOptionId(
      "epicrisis_sedation_medication",
      "Midazolam",
    );
    const morphineId = await findSeededOptionId(
      "epicrisis_sedation_medication",
      "Morfina",
    );
    const deliriumId = await findSeededOptionId(
      "epicrisis_sedation_reason",
      "Delirio",
    );
    const epicrisisId = await issue(await insertFictitiousGuestId(), {
      hasSedation: true,
      sedationMedicationOptionIds: [midazolamId],
      sedationReasonOptionIds: [deliriumId],
    });
    await renameOption(deliriumId, "Delirio hiperactivo");

    await expect(
      save(await loadEditForm(epicrisisId), {
        sedationMedicationOptionIds: [morphineId],
      }),
    ).resolves.toEqual({ status: "success" });

    await expect(loadView(epicrisisId)).resolves.toMatchObject({
      sedation: { medicationLabels: ["Morfina"], reasonLabels: ["Delirio"] },
    });
    await expect(listAuditActions(epicrisisId)).resolves.toEqual([
      "epicrisis.created",
      "epicrisis_sedation_medication.created",
      "epicrisis_sedation_reason.created",
      "epicrisis.updated",
      "epicrisis_sedation_medication.deleted",
      "epicrisis_sedation_medication.created",
    ]);
  });

  it("RN-14: sin permiso de modificar, el servidor rechaza la edición", async () => {
    await signInAsSuperUser();
    const epicrisisId = await issue(await insertFictitiousGuestId());
    const form = await loadEditForm(epicrisisId);
    await restrictSignedInUserTo(["epicrises.records.view"]);
    const { access } = await getCurrentUser();

    expect(findEpicrisisEditBlock(access, await loadView(epicrisisId))).toBe(
      "missingPermission",
    );
    await expect(save(form, { comment: "Sin permiso." })).rejects.toMatchObject(
      { digest: FORBIDDEN_DIGEST },
    );
  });

  it("RN-01: el formulario de edición propone las fechas guardadas y limita a hoy", async () => {
    await signInAsSuperUser();
    const epicrisisId = await issue(await insertFictitiousGuestId());

    await expect(loadEditForm(epicrisisId)).resolves.toMatchObject({
      today: getBusinessDate(new Date()),
      guest: { fullName: "Persona Ficticia", dni: "11222333" },
      initialEpicrisis: {
        careStartDate: HOSPITALIZATION_DATE,
        careEndDate: "2026-11-20",
        healthInsuranceOptionId: "",
        comment: "",
      },
    });
  });
});
