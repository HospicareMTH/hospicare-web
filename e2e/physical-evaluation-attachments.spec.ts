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

function attachmentsSection(page: Page, label: string) {
  return page.getByRole("region", { name: label });
}

test("RF-ADJ-01, RF-FIS-02: sube un PDF a la evaluación física de ingreso", async ({
  page,
}) => {
  const guestId = await insertNamedGuest({
    clinicalRecordNumber: 900_781,
    firstName: "Alba",
    dni: "30444181",
  });
  await insertPhysicalEvaluation(guestId);

  await page.goto(`/huespedes/${guestId}/evaluacion-fisica`);
  await signIn(page);
  const section = attachmentsSection(page, "Adjuntos (0)");
  await expect(
    section.getByText("Esta evaluación física de ingreso no tiene adjuntos."),
  ).toBeVisible();

  await section.getByRole("button", { name: "Subir adjuntos" }).click();
  const dialog = page.getByRole("dialog", { name: "Subir adjuntos" });
  await dialog.getByLabel("Archivos").setInputFiles(FICTITIOUS_PDF);
  await dialog.getByRole("button", { name: "Subir", exact: true }).click();

  await expect(page.getByText("Se subió 1 adjunto.")).toBeVisible();
  await expect(
    attachmentsSection(page, "Adjuntos (1)").getByRole("link", {
      name: "Abrir laboratorio-ficticio.pdf (se abre en una pestaña nueva)",
    }),
  ).toBeVisible();
});

test("RF-ADJ-01: sin evaluación física cargada, avisa que se adjunta después de guardarla", async ({
  page,
}) => {
  const guestId = await insertNamedGuest({
    clinicalRecordNumber: 900_782,
    firstName: "Berta",
    dni: "30444182",
  });

  await page.goto(`/huespedes/${guestId}/evaluacion-fisica`);
  await signIn(page);

  await expect(
    page.getByText(
      "Vas a poder adjuntar documentos después de guardar la evaluación física de ingreso.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Subir adjuntos" }),
  ).toHaveCount(0);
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
  await getDatabase()
    .insert(attachments)
    .values(
      buildFictitiousAttachment({
        physicalEvaluationId: evaluationId,
        fileName: "radiografia.pdf",
      }),
    );
  await insertEpicrisis(guestId, {
    guestFirstName: "Clara",
    guestLastName: "Física",
    guestDni: "30444183",
  });

  await page.goto(`/huespedes/${guestId}/evaluacion-fisica`);
  await signIn(page);
  const section = attachmentsSection(page, "Adjuntos (1)");

  await expect(section.getByText("radiografia.pdf")).toBeVisible();
  await expect(
    section.getByRole("button", { name: "Subir adjuntos" }),
  ).toHaveCount(0);
  await expect(
    section.getByRole("button", { name: "Eliminar radiografia.pdf" }),
  ).toHaveCount(0);
});
