import { expect, type Page, test } from "@playwright/test";
import { sql } from "drizzle-orm";

import { findUserIdByEmail } from "../src/modules/access/auth/repository";
import { insertGuest } from "../src/modules/guests/test-fixtures";
import { getDatabase } from "../src/platform/database/client";
import { FICTITIOUS_SUPER_USER, signIn } from "./fixtures";

const MEETING_TEXT = "Se acordó reforzar el acompañamiento a la familia.";
const CORRECTED_TEXT = "Se acordó reforzar el acompañamiento nocturno.";
const CLARIFICATION_TEXT = "La familia ya fue avisada.";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.165" } });

async function insertNamedGuest(
  clinicalRecordNumber: number,
  firstName: string,
): Promise<string> {
  const [guest] = await insertGuest({
    clinicalRecordNumber,
    firstName,
    lastName: "Reunida",
    dni: "37111222",
  });
  if (!guest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  return guest.id;
}

async function insertMeetingOutOfWindow(guestId: string): Promise<void> {
  const authorUserId = await findUserIdByEmail(FICTITIOUS_SUPER_USER.email);
  if (!authorUserId) {
    throw new Error("Falta el usuario ficticio.");
  }
  await getDatabase().execute(
    sql`insert into team_meetings (
          guest_id, author_user_id, signature, meeting_date, text,
          created_at, editable_until, updated_at
        ) values (
          ${guestId}, ${authorUserId}, 'Super user', '2026-01-15', ${MEETING_TEXT},
          now() - interval '2 days', now() - interval '1 day', now() - interval '2 days'
        )`,
  );
}

// Cada huésped de estas pruebas tiene una sola reunión: la primera de la pestaña.
function onlyMeeting(page: Page) {
  return page
    .getByRole("tabpanel", { name: "Reunión de equipo" })
    .getByRole("listitem")
    .first();
}

test("RF-REU-01 a RF-REU-07: el autor registra, corrige, agrega una nota y anula su reunión", async ({
  page,
}) => {
  const guestId = await insertNamedGuest(900_811, "Tobías");

  await page.goto(`/huespedes/${guestId}?pestana=reunion-de-equipo`);
  await signIn(page);
  await expect(
    page.getByText("Todavía no hay reuniones de equipo registradas."),
  ).toBeVisible();
  await expect(page.getByText(/^Se firma como/)).toHaveText(
    "Se firma como Super user.",
  );
  const dateField = page.getByRole("textbox", { name: "Fecha de la reunión" });
  const textField = page.getByRole("textbox", {
    name: "Resumen de la reunión",
  });
  await dateField.fill("15/01/2026");
  await textField.fill("Corta");
  await page.getByRole("button", { name: "Registrar reunión" }).click();
  await expect(
    page.getByText("El resumen debe tener al menos 10 caracteres."),
  ).toBeVisible();
  await expect(dateField).toHaveValue("15/01/2026");
  await expect(textField).toHaveValue("Corta");
  await textField.fill(MEETING_TEXT);
  await page.getByRole("button", { name: "Registrar reunión" }).click();
  await expect(page.getByText("Reunión registrada.")).toBeVisible();

  const item = onlyMeeting(page);
  await expect(item).toContainText("Podés corregirla hasta el");
  await item.getByRole("button", { name: "Editar" }).click();
  await item
    .getByRole("textbox", { name: "Fecha de la reunión" })
    .fill("16/01/2026");
  await item
    .getByRole("textbox", { name: "Resumen de la reunión" })
    .fill(CORRECTED_TEXT);
  await item.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Guardaste los cambios.")).toBeVisible();

  const correctedItem = onlyMeeting(page);
  await expect(correctedItem).toContainText(CORRECTED_TEXT);
  await expect(correctedItem).toContainText("Reunión del 16/01/2026");
  await expect(correctedItem).toContainText("Modificada el");
  await correctedItem
    .getByRole("button", { name: "Agregar nota aclaratoria" })
    .click();
  await correctedItem
    .getByRole("textbox", { name: "Nota aclaratoria" })
    .fill(CLARIFICATION_TEXT);
  await correctedItem.getByRole("button", { name: "Guardar nota" }).click();
  await expect(page.getByText("Nota aclaratoria agregada.")).toBeVisible();
  await expect(correctedItem).toContainText(`Nota aclaratoria · `);
  await expect(correctedItem).toContainText(CLARIFICATION_TEXT);

  await correctedItem.getByRole("button", { name: "Anular" }).click();
  const dialog = page.getByRole("dialog", { name: /^Anular la reunión del/ });
  await dialog
    .getByRole("textbox", { name: "Motivo" })
    .fill("Cargada en el huésped equivocado");
  await dialog.getByRole("button", { name: "Anular reunión" }).click();

  await expect(page.getByText("Reunión anulada.")).toBeVisible();
  await expect(
    page.getByText("Todavía no hay reuniones de equipo registradas."),
  ).toBeVisible();
});

test("RF-HUE-04: Reunión de equipo es la última pestaña de la ficha", async ({
  page,
}) => {
  const guestId = await insertNamedGuest(900_814, "Wanda");

  await page.goto(`/huespedes/${guestId}`);
  await signIn(page);

  await expect(page.getByRole("tab")).toHaveText([
    "Internación",
    "Evolución diaria",
    "Indicaciones",
    "Evaluaciones",
    "Reunión de equipo",
  ]);
});

test("CA-25: fuera de la ventana queda bloqueada y solo admite una nota aclaratoria", async ({
  page,
}) => {
  const guestId = await insertNamedGuest(900_812, "Ulises");
  await insertMeetingOutOfWindow(guestId);

  await page.goto(`/huespedes/${guestId}?pestana=reunion-de-equipo`);
  await signIn(page);
  const item = onlyMeeting(page);
  await expect(item).toContainText("Bloqueada");
  await expect(item.getByRole("button", { name: "Editar" })).toHaveCount(0);
  await expect(item.getByRole("button", { name: "Anular" })).toHaveCount(0);

  await item.getByRole("button", { name: "Agregar nota aclaratoria" }).click();
  await item
    .getByRole("textbox", { name: "Nota aclaratoria" })
    .fill(CLARIFICATION_TEXT);
  await item.getByRole("button", { name: "Guardar nota" }).click();

  await expect(page.getByText("Nota aclaratoria agregada.")).toBeVisible();
  await expect(item).toContainText(CLARIFICATION_TEXT);
});

test("RNF-15: la pestaña Reunión de equipo no se desplaza de costado en el teléfono", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const guestId = await insertNamedGuest(900_813, "Vera");
  await insertMeetingOutOfWindow(guestId);

  await page.goto(`/huespedes/${guestId}?pestana=reunion-de-equipo`);
  await signIn(page);
  await expect(onlyMeeting(page)).toContainText("Reunión del 15/01/2026");

  const hasHorizontalScroll = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );
  expect(hasHorizontalScroll).toBe(false);
});
