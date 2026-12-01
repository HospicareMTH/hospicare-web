import { expect, test } from "@playwright/test";

import {
  insertEpicrisis,
  insertFictitiousGuestId,
} from "../src/modules/epicrises/test-fixtures";
import { signIn } from "./fixtures";

const VALID_REASON = "Se emitió para otra persona.";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.20" } });

async function insertNamedEpicrisis(
  clinicalRecordNumber: number,
  identity: { firstName: string; lastName: string; dni: string },
): Promise<string> {
  const guestId = await insertFictitiousGuestId(clinicalRecordNumber, identity);
  return insertEpicrisis(guestId, {
    guestFirstName: identity.firstName,
    guestLastName: identity.lastName,
    guestDni: identity.dni,
  });
}

test("CA-16, RF-EPI-09: anula la epicrisis desde el detalle y el registro del huésped se reabre", async ({
  page,
}) => {
  const epicrisisId = await insertNamedEpicrisis(900_751, {
    firstName: "Nora",
    lastName: "Reabierta",
    dni: "30666151",
  });

  await page.goto(`/epicrisis/${epicrisisId}`);
  await signIn(page);
  await page.getByRole("button", { name: "Anular" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Anular la epicrisis de Nora Reabierta",
  });
  await expect(dialog).toContainText(
    "El registro del huésped se vuelve a abrir",
  );
  await dialog.getByRole("textbox", { name: "Motivo" }).fill(VALID_REASON);
  await dialog.getByRole("button", { name: "Anular epicrisis" }).click();

  await expect(page.getByText("Epicrisis anulada.")).toBeVisible();
  await expect(page.getByText(`Motivo: ${VALID_REASON}`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Anular" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Editar" })).toHaveCount(0);

  await page.getByRole("link", { name: "Ver huésped" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Nora Reabierta" }),
  ).toBeVisible();
  await expect(page.getByText(/Registro cerrado por la epicrisis/)).toHaveCount(
    0,
  );
  await expect(page.getByRole("link", { name: "Editar" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Emitir epicrisis" }),
  ).toBeVisible();
});

test("RF-EPI-09: el listado ofrece Anular y la fila queda como anulada", async ({
  page,
}) => {
  await insertNamedEpicrisis(900_752, {
    firstName: "Olga",
    lastName: "Listada",
    dni: "30666152",
  });

  await page.goto("/epicrisis?buscar=30666152");
  await signIn(page);
  await page.getByRole("button", { name: "Acciones de Olga Listada" }).click();
  await page.getByRole("menuitem", { name: "Anular" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Anular la epicrisis de Olga Listada",
  });
  await dialog.getByRole("textbox", { name: "Motivo" }).fill(VALID_REASON);
  await dialog.getByRole("button", { name: "Anular epicrisis" }).click();

  await expect(page.getByText("Epicrisis anulada.")).toBeVisible();
  await expect(
    page
      .getByRole("row", { name: /Olga Listada/ })
      .getByText("Anulada", { exact: true }),
  ).toBeVisible();
});
