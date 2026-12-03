import { expect, type Page, test } from "@playwright/test";
import { sql } from "drizzle-orm";

import { findUserIdByEmail } from "../src/modules/access/auth/repository";
import { insertGuest } from "../src/modules/guests/test-fixtures";
import { registerMedicalOrder } from "../src/modules/medical-orders/service";
import { getDatabase } from "../src/platform/database/client";
import { FICTITIOUS_SUPER_USER, signIn } from "./fixtures";

const ORDER_TEXT = "GENERALES:\n1. Controlar signos vitales en cada turno.";
const CORRECTED_TEXT =
  "GENERALES:\n1. Controlar signos vitales cada 6 horas y según necesidad.";
const CLARIFICATION_TEXT = "Se aclara que el control incluye saturación.";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.67" } });

async function insertNamedGuest(
  clinicalRecordNumber: number,
  firstName: string,
): Promise<string> {
  const [guest] = await insertGuest({
    clinicalRecordNumber,
    firstName,
    lastName: "Corregida",
    dni: "39111333",
  });
  if (!guest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  return guest.id;
}

async function findSuperUserId(): Promise<string> {
  const superUserId = await findUserIdByEmail(FICTITIOUS_SUPER_USER.email);
  if (!superUserId) {
    throw new Error("Falta el usuario ficticio.");
  }
  return superUserId;
}

async function insertMedicalOrderOutOfWindow(guestId: string): Promise<void> {
  const authorUserId = await findSuperUserId();
  await getDatabase().execute(
    sql`insert into medical_orders (
          guest_id, author_user_id, signature, signer_name, text,
          created_at, editable_until, updated_at
        ) values (
          ${guestId}, ${authorUserId}, 'Super user', 'Ana Prueba', ${ORDER_TEXT},
          now() - interval '2 days', now() - interval '1 day', now() - interval '2 days'
        )`,
  );
}

// Cada huésped de estas pruebas tiene una sola indicación: la primera de la pestaña.
function onlyMedicalOrder(page: Page) {
  return page
    .getByRole("tabpanel", { name: "Indicaciones" })
    .getByRole("listitem")
    .first();
}

test("RF-IND-04, RF-IND-05, RF-IND-06: el autor corrige, agrega una nota y anula su indicación", async ({
  page,
}) => {
  const guestId = await insertNamedGuest(900_903, "Elsa");
  await registerMedicalOrder(await findSuperUserId(), guestId, ORDER_TEXT);

  await page.goto(`/huespedes/${guestId}?pestana=indicaciones`);
  await signIn(page);

  const item = onlyMedicalOrder(page);
  await expect(item).toContainText("Podés corregirla hasta el");
  await item.getByRole("button", { name: "Editar" }).click();
  const field = item.getByRole("textbox", { name: "Indicación" });
  await expect(field).toHaveValue(ORDER_TEXT);
  await field.fill(CORRECTED_TEXT);
  await item.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Guardaste los cambios.")).toBeVisible();

  const correctedItem = onlyMedicalOrder(page);
  await expect(correctedItem).toContainText("cada 6 horas y según necesidad");
  await expect(correctedItem).toContainText("Modificada el");
  await correctedItem
    .getByRole("button", { name: "Agregar nota aclaratoria" })
    .click();
  await correctedItem
    .getByRole("textbox", { name: "Nota aclaratoria" })
    .fill(CLARIFICATION_TEXT);
  await correctedItem.getByRole("button", { name: "Guardar nota" }).click();
  await expect(page.getByText("Nota aclaratoria agregada.")).toBeVisible();
  await expect(correctedItem).toContainText("Nota aclaratoria · ");
  await expect(correctedItem).toContainText(CLARIFICATION_TEXT);

  await correctedItem.getByRole("button", { name: "Anular" }).click();
  const dialog = page.getByRole("dialog", {
    name: /^Anular la indicación del/,
  });
  await dialog
    .getByRole("textbox", { name: "Motivo" })
    .fill("Cargada en el huésped equivocado");
  await dialog.getByRole("button", { name: "Anular indicación" }).click();

  await expect(page.getByText("Indicación anulada.")).toBeVisible();
  await expect(
    page.getByText("Todavía no hay indicaciones registradas."),
  ).toBeVisible();
});

test("CA-23: fuera de la ventana queda bloqueada y solo admite una nota aclaratoria", async ({
  page,
}) => {
  const guestId = await insertNamedGuest(900_904, "Fermina");
  await insertMedicalOrderOutOfWindow(guestId);

  await page.goto(`/huespedes/${guestId}?pestana=indicaciones`);
  await signIn(page);
  const item = onlyMedicalOrder(page);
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
