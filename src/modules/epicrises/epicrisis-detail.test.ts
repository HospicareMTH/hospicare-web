// @vitest-environment node

import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDatabase, runInTransactionAs } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";

import {
  findActiveEpicrisisSummary,
  findEpicrisis,
  findEpicrisisToView,
} from "./service";
import {
  epicrises,
  epicrisisSedationMedications,
  epicrisisSedationReasons,
} from "./tables";
import {
  buildFictitiousEpicrisis,
  createActorUserId,
  findSeededOptionId,
  insertEpicrisis,
  insertFictitiousGuestId,
} from "./test-fixtures";

const ANNULMENT_REASON = "Se emitió para el huésped equivocado.";

async function emitAs(actorUserId: string, guestId: string): Promise<string> {
  const [emitted] = await runInTransactionAs(actorUserId, (transaction) =>
    transaction
      .insert(epicrises)
      .values(
        buildFictitiousEpicrisis(guestId, {
          createdByUserId: actorUserId,
          updatedByUserId: actorUserId,
          issuerLicenseNumber: "MN 12345",
        }),
      )
      .returning({ id: epicrises.id }),
  );
  if (!emitted) {
    throw new Error("No se emitió la epicrisis de prueba.");
  }
  return emitted.id;
}

describe("epicrisis: detalle", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RN-09, RF-EPI-04, RF-DOC-01: devuelve la identidad y la firma guardadas, su estado y el número de historia clínica del huésped", async () => {
    const actorUserId = await createActorUserId();
    const guestId = await insertFictitiousGuestId(57);
    const epicrisisId = await emitAs(actorUserId, guestId);

    const epicrisis = await findEpicrisis(epicrisisId);

    expect(epicrisis).toMatchObject({
      id: epicrisisId,
      guestId,
      guestClinicalRecordNumber: 57,
      guestFirstName: "Persona",
      guestLastName: "Ficticia",
      guestDni: "11222333",
      guestAge: 76,
      followUpDays: 8,
      issuerLicenseNumber: "MN 12345",
      status: "editable",
      issuerName: "Ana Prueba",
      lastUpdate: null,
      annulment: null,
    });
  });

  it("14.3: muestra la sedación con las etiquetas guardadas, en orden alfabético", async () => {
    const guestId = await insertFictitiousGuestId();
    const epicrisisId = await insertEpicrisis(guestId, { hasSedation: true });
    await getDatabase()
      .insert(epicrisisSedationMedications)
      .values([
        {
          epicrisisId,
          optionId: await findSeededOptionId(
            "epicrisis_sedation_medication",
            "Morfina",
          ),
          optionLabel: "Morfina",
        },
        {
          epicrisisId,
          optionId: await findSeededOptionId(
            "epicrisis_sedation_medication",
            "Midazolam",
          ),
          optionLabel: "Midazolam",
        },
      ]);
    await getDatabase()
      .insert(epicrisisSedationReasons)
      .values({
        epicrisisId,
        optionId: await findSeededOptionId(
          "epicrisis_sedation_reason",
          "Delirio",
        ),
        optionLabel: "Delirio",
      });

    const epicrisis = await findEpicrisis(epicrisisId);

    expect(epicrisis?.sedation).toEqual({
      medicationLabels: ["Midazolam", "Morfina"],
      reasonLabels: ["Delirio"],
    });
  });

  it("RF-EPI-09: una anulada muestra quién, cuándo y el motivo, y deja de cerrar el registro", async () => {
    const actorUserId = await createActorUserId();
    const guestId = await insertFictitiousGuestId();
    const epicrisisId = await emitAs(actorUserId, guestId);
    await expect(findActiveEpicrisisSummary(guestId)).resolves.toMatchObject({
      id: epicrisisId,
      reason: "discharge",
    });

    await runInTransactionAs(actorUserId, (transaction) =>
      transaction
        .update(epicrises)
        .set({
          annulledAt: new Date(),
          annulledByUserId: actorUserId,
          annulmentReason: ANNULMENT_REASON,
        })
        .where(eq(epicrises.id, epicrisisId)),
    );

    await expect(findEpicrisis(epicrisisId)).resolves.toMatchObject({
      status: "annulled",
      annulment: { actorName: "Ana Prueba", reason: ANNULMENT_REASON },
    });
    await expect(findActiveEpicrisisSummary(guestId)).resolves.toBeNull();
  });

  it("8.2: pasado el límite figura como firme, y una modificación muestra quién la hizo", async () => {
    const actorUserId = await createActorUserId();
    const guestId = await insertFictitiousGuestId();
    const epicrisisId = await emitAs(actorUserId, guestId);

    await runInTransactionAs(actorUserId, (transaction) =>
      transaction
        .update(epicrises)
        .set({
          createdAt: new Date("2026-11-20T12:00:00.000Z"),
          editableUntil: new Date("2026-11-21T12:00:00.000Z"),
          updatedAt: new Date("2026-11-20T13:00:00.000Z"),
          comment: "Se fue con su familia.",
        })
        .where(eq(epicrises.id, epicrisisId)),
    );

    await expect(findEpicrisis(epicrisisId)).resolves.toMatchObject({
      status: "firm",
      lastUpdate: { actorName: "Ana Prueba" },
    });
  });

  it.each(["no-es-un-id", "00000000-0000-4000-8000-000000000000"])(
    "RF-ROL-09: con el identificador %j no devuelve nada",
    async (candidateId) => {
      await expect(findEpicrisis(candidateId)).resolves.toBeNull();
    },
  );
});

describe("epicrisis: vista en solo lectura", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-EPI-04, 14.3: arma el formulario con la identidad y los textos guardados aunque el catálogo cambie", async () => {
    const guestId = await insertFictitiousGuestId();
    const osdeId = await findSeededOptionId("health_insurance", "OSDE");
    const morfinaId = await findSeededOptionId(
      "epicrisis_sedation_medication",
      "Morfina",
    );
    const midazolamId = await findSeededOptionId(
      "epicrisis_sedation_medication",
      "Midazolam",
    );
    const epicrisisId = await insertEpicrisis(guestId, {
      healthInsuranceOptionId: osdeId,
      healthInsuranceLabel: "OSDE",
      hasSedation: true,
    });
    await getDatabase()
      .insert(epicrisisSedationMedications)
      .values([
        { epicrisisId, optionId: morfinaId, optionLabel: "Morfina" },
        { epicrisisId, optionId: midazolamId, optionLabel: "Midazolam" },
      ]);
    await getDatabase().execute(
      sql`update catalog_options set label = 'OSDE Renombrada' where id = ${osdeId}`,
    );
    await getDatabase().execute(
      sql`update catalog_options set is_active = false where id = ${morfinaId}`,
    );
    await getDatabase().execute(
      sql`update guests set first_name = 'Nombre Nuevo' where id = ${guestId}`,
    );

    const found = await findEpicrisisToView(epicrisisId);

    expect(found?.epicrisis.id).toBe(epicrisisId);
    expect(found?.form.guest).toEqual({
      id: guestId,
      fullName: "Persona Ficticia",
      dni: "11222333",
      birthDate: expect.any(String),
    });
    expect(found?.form.initialEpicrisis).toMatchObject({
      healthInsuranceOptionId: osdeId,
      hasSedation: true,
    });
    expect(found?.form.catalogs.healthInsurance).toMatchObject({
      canCreate: false,
      options: [{ id: osdeId, label: "OSDE", isActive: true }],
    });
    expect(found?.form.catalogs.sedationMedication.options).toEqual([
      { id: midazolamId, label: "Midazolam", isActive: true },
      { id: morfinaId, label: "Morfina", isActive: true },
    ]);
    expect(
      [
        ...(found?.form.initialEpicrisis.sedationMedicationOptionIds ?? []),
      ].sort(),
    ).toEqual([midazolamId, morfinaId].sort());
  });

  it.each(["no-es-un-id", "00000000-0000-4000-8000-000000000000"])(
    "RF-EPI-01: con un identificador inválido o inexistente (%s) no devuelve nada",
    async (candidateId) => {
      await expect(findEpicrisisToView(candidateId)).resolves.toBeNull();
    },
  );
});
