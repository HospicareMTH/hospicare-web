import { expect, type Page, test } from "@playwright/test";
import { sql } from "drizzle-orm";

import { attachments } from "../src/modules/attachments/tables";
import { buildFictitiousAttachment } from "../src/modules/attachments/test-fixtures";
import { insertEpicrisis } from "../src/modules/epicrises/test-fixtures";
import { insertGuest } from "../src/modules/guests/test-fixtures";
import { getDatabase } from "../src/platform/database/client";
import { signIn } from "./fixtures";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.23" } });

const FICTITIOUS_PDF = {
  name: "laboratorio-ficticio.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.7 laboratorio ficticio de una prueba"),
};

type FictitiousGuest = {
  clinicalRecordNumber: number;
  firstName: string;
  dni: string;
};

async function insertNamedGuest({
  clinicalRecordNumber,
  firstName,
  dni,
}: FictitiousGuest): Promise<string> {
  const [guest] = await insertGuest({
    clinicalRecordNumber,
    firstName,
    lastName: "Física",
    dni,
  });
  if (!guest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  return guest.id;
}

async function insertPhysicalEvaluation(guestId: string): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into physical_admission_evaluations (
          guest_id, evaluation_date, pain_score, tiredness_score, nausea_score,
          depression_score, anxiety_score, drowsiness_score, appetite_score,
          dyspnea_score, sleep_difficulty_score, wellbeing_score,
          has_pressure_ulcers, has_edemas, has_ostomies
        ) values (
          ${guestId}, '2026-11-20', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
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

const CLOSED_GUEST_MESSAGE =
  "El registro de este huésped está cerrado por una epicrisis activa: no se puede modificar.";

const ESAS_SYMPTOMS = [
  "Dolor",
  "Cansancio",
  "Náuseas",
  "Depresión",
  "Ansiedad",
  "Somnolencia",
  "Apetito",
  "Disnea",
  "Dificultad para dormir",
  "Bienestar",
];

function attachmentsSection(page: Page, label: string) {
  return page.getByRole("region", { name: label });
}

async function chooseNoSymptoms(page: Page) {
  for (const symptom of ESAS_SYMPTOMS) {
    await page
      .getByRole("radiogroup", { name: symptom, exact: true })
      .getByRole("radio", { name: "0, Nada", exact: true })
      .click();
  }
}

async function insertAttachment(
  physicalEvaluationId: string,
  fileName: string,
) {
  await getDatabase()
    .insert(attachments)
    .values(buildFictitiousAttachment({ physicalEvaluationId, fileName }));
}

test("RF-ADJ-01, RF-FIS-01: al cargar la evaluación se eligen archivos que se suben recién al guardarla", async ({
  page,
}) => {
  const guestId = await insertNamedGuest({
    clinicalRecordNumber: 900_781,
    firstName: "Alba",
    dni: "30444181",
  });

  await page.goto(`/huespedes/${guestId}/evaluacion-fisica`);
  await signIn(page);
  const editor = attachmentsSection(page, "Adjuntos");
  await editor.getByLabel("Agregar archivos").setInputFiles(FICTITIOUS_PDF);
  await expect(
    editor.getByText("Se suben al guardar la evaluación."),
  ).toBeVisible();
  await expect(
    editor.getByRole("button", { name: "Quitar laboratorio-ficticio.pdf" }),
  ).toBeVisible();
  await chooseNoSymptoms(page);
  await page.getByRole("button", { name: "Guardar evaluación" }).click();

  await expect(
    page.getByText("Evaluación física de ingreso cargada."),
  ).toBeVisible();
  await expect(page.getByText("Se subió 1 adjunto.")).toBeVisible();
  const savedAttachments = attachmentsSection(page, "Adjuntos (1)");
  await expect(
    savedAttachments.getByRole("link", {
      name: "Abrir laboratorio-ficticio.pdf (se abre en una pestaña nueva)",
    }),
  ).toBeVisible();
  await expect(savedAttachments.getByLabel("Agregar archivos")).toHaveCount(0);
  await expect(
    savedAttachments.getByRole("button", {
      name: "Eliminar laboratorio-ficticio.pdf",
    }),
  ).toHaveCount(0);
});

test("RF-ADJ-03: al modificar la evaluación se marca un adjunto y se elimina recién al guardar", async ({
  page,
}) => {
  const guestId = await insertNamedGuest({
    clinicalRecordNumber: 900_782,
    firstName: "Berta",
    dni: "30444182",
  });
  const evaluationId = await insertPhysicalEvaluation(guestId);
  await insertAttachment(evaluationId, "radiografia.pdf");

  await page.goto(`/huespedes/${guestId}/evaluacion-fisica/editar`);
  await signIn(page);
  const editor = attachmentsSection(page, "Adjuntos (1)");
  await editor
    .getByRole("button", { name: "Eliminar radiografia.pdf" })
    .click();
  await expect(editor.getByText("Se elimina al guardar")).toBeVisible();
  await page.getByRole("button", { name: "Guardar cambios" }).click();

  await expect(page.getByText("Se eliminó radiografia.pdf.")).toBeVisible();
  await expect(page).toHaveURL(
    new RegExp(`/huespedes/${guestId}/evaluacion-fisica$`),
  );
  await expect(
    attachmentsSection(page, "Adjuntos (0)").getByText(
      "Esta evaluación física de ingreso no tiene adjuntos.",
    ),
  ).toBeVisible();
});

test("CA-14, RN-05: con epicrisis activa los adjuntos de la evaluación física se pueden ver pero no subir ni eliminar", async ({
  page,
}) => {
  const guestId = await insertNamedGuest({
    clinicalRecordNumber: 900_783,
    firstName: "Clara",
    dni: "30444183",
  });
  const evaluationId = await insertPhysicalEvaluation(guestId);
  await insertAttachment(evaluationId, "radiografia.pdf");
  await insertEpicrisis(guestId, {
    guestFirstName: "Clara",
    guestLastName: "Física",
    guestDni: "30444183",
  });

  await page.goto(`/huespedes/${guestId}/evaluacion-fisica`);
  await signIn(page);
  const section = attachmentsSection(page, "Adjuntos (1)");

  await expect(section.getByText("radiografia.pdf")).toBeVisible();
  await expect(section.getByLabel("Agregar archivos")).toHaveCount(0);
  await expect(
    section.getByRole("button", { name: "Eliminar radiografia.pdf" }),
  ).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Modificar" })).toHaveCount(0);

  await page.goto(`/huespedes/${guestId}/evaluacion-fisica/editar`);
  await expect(page.getByText(CLOSED_GUEST_MESSAGE)).toBeVisible();
  await expect(page.getByLabel("Agregar archivos")).toHaveCount(0);
});
