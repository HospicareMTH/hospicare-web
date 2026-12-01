import { expect, test } from "@playwright/test";
import { sql } from "drizzle-orm";

import { findUserIdByEmail } from "../src/modules/access/auth/repository";
import { insertInterview } from "../src/modules/admissions/test-fixtures";
import { insertEpicrisis } from "../src/modules/epicrises/test-fixtures";
import { insertGuest } from "../src/modules/guests/test-fixtures";
import { getDatabase } from "../src/platform/database/client";
import { FICTITIOUS_SUPER_USER, signIn } from "./fixtures";

const CLOSED_GUEST_MESSAGE =
  "El registro de este huésped está cerrado por una epicrisis activa: no se puede modificar.";
const CLOSED_INTERVIEW_MESSAGE =
  "El huésped de esta entrevista tiene una epicrisis activa: la entrevista no se puede modificar.";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.18" } });

type ClosedGuest = {
  clinicalRecordNumber: number;
  firstName: string;
  dni: string;
};

async function insertClosedGuestOfInterview({
  clinicalRecordNumber,
  firstName,
  dni,
}: ClosedGuest): Promise<{ guestId: string; interviewId: string }> {
  const [interview] = await insertInterview({
    guestFirstName: firstName,
    guestLastName: "Cerrada",
  });
  if (!interview) {
    throw new Error("No se creó la entrevista de prueba.");
  }
  const [guest] = await insertGuest({
    clinicalRecordNumber,
    firstName,
    lastName: "Cerrada",
    dni,
    origin: "admission",
    admissionInterviewId: interview.id,
  });
  if (!guest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  await insertEvolutionWithinWindow(guest.id);
  await insertEpicrisis(guest.id, {
    guestFirstName: firstName,
    guestLastName: "Cerrada",
    guestDni: dni,
  });
  return { guestId: guest.id, interviewId: interview.id };
}

async function insertEvolutionWithinWindow(guestId: string): Promise<void> {
  const authorUserId = await findUserIdByEmail(FICTITIOUS_SUPER_USER.email);
  if (!authorUserId) {
    throw new Error("Falta el usuario ficticio.");
  }
  await getDatabase().execute(
    sql`insert into daily_evolutions (
          guest_id, author_user_id, signature, text,
          created_at, editable_until, updated_at
        ) values (
          ${guestId}, ${authorUserId}, 'Super user',
          'Pasó la noche tranquila, sin dolor ni disnea.',
          now(), now() + interval '1 day', now()
        )`,
  );
}

test("CA-14, RF-EPI-07: con epicrisis activa la ficha, las evoluciones y las evaluaciones no ofrecen cambios", async ({
  page,
}) => {
  const { guestId } = await insertClosedGuestOfInterview({
    clinicalRecordNumber: 900_731,
    firstName: "Rosa",
    dni: "30444131",
  });

  await page.goto(`/huespedes/${guestId}`);
  await signIn(page);
  await expect(
    page.getByText(/Registro cerrado por la epicrisis/),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Editar" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Anular" })).toHaveCount(0);

  await page.getByRole("tab", { name: "Evolución diaria" }).click();
  const evolutions = page.getByRole("tabpanel", { name: "Evolución diaria" });
  await expect(evolutions.getByText("Bloqueada")).toBeVisible();
  await expect(
    evolutions.getByRole("textbox", { name: "Nueva evolución" }),
  ).toHaveCount(0);
  await expect(
    evolutions.getByRole("button", { name: "Agregar nota aclaratoria" }),
  ).toHaveCount(0);
  await expect(evolutions.getByRole("button", { name: "Editar" })).toHaveCount(
    0,
  );

  await page.getByRole("tab", { name: "Evaluaciones" }).click();
  const evaluations = page.getByRole("tabpanel", { name: "Evaluaciones" });
  await expect(
    evaluations.getByRole("button", { name: "Cargar evaluación CAM" }),
  ).toHaveCount(0);
  await expect(
    evaluations.getByRole("link", {
      name: "Cargar evaluación física de ingreso",
    }),
  ).toHaveCount(0);

  await page.goto(`/huespedes/${guestId}/editar`);
  await expect(page.getByText(CLOSED_GUEST_MESSAGE)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Guardar cambios" }),
  ).toHaveCount(0);

  await page.goto(`/huespedes/${guestId}/evaluacion-fisica`);
  await expect(page.getByText(CLOSED_GUEST_MESSAGE)).toBeVisible();

  await page.goto("/huespedes?buscar=30444131");
  await page.getByRole("button", { name: "Acciones de Rosa Cerrada" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Ver huésped" }),
  ).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Editar" })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "Anular" })).toHaveCount(0);
});

test("CA-14, RF-ENT-04, RF-ENT-05: la entrevista del huésped con epicrisis activa no se edita ni se anula", async ({
  page,
}) => {
  const { interviewId } = await insertClosedGuestOfInterview({
    clinicalRecordNumber: 900_732,
    firstName: "Inés",
    dni: "30444132",
  });

  await page.goto(`/admisiones/${interviewId}`);
  await signIn(page);
  await expect(page.getByText(CLOSED_INTERVIEW_MESSAGE)).toBeVisible();
  await expect(page.getByRole("link", { name: "Editar" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Anular" })).toHaveCount(0);

  await page.goto(`/admisiones/${interviewId}/editar`);
  await expect(page.getByText(CLOSED_INTERVIEW_MESSAGE)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Ver la entrevista" }),
  ).toBeVisible();

  await page.goto("/admisiones?buscar=In%C3%A9s%20Cerrada");
  await page
    .getByRole("button", { name: "Acciones de la entrevista de Inés Cerrada" })
    .click();
  await expect(
    page.getByRole("menuitem", { name: "Ver entrevista" }),
  ).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Editar" })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "Anular" })).toHaveCount(0);
});
