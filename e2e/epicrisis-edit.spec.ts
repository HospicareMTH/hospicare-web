import { expect, test } from "@playwright/test";

import { findUserIdByEmail } from "../src/modules/access/auth/repository";
import {
  insertEpicrisis,
  insertFictitiousGuestId,
} from "../src/modules/epicrises/test-fixtures";
import { FICTITIOUS_SUPER_USER, signIn } from "./fixtures";

const NOT_ISSUER_MESSAGE =
  "Solo quien emitió esta epicrisis puede modificarla, porque se imprime con su firma.";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.19" } });

async function insertNamedEpicrisis(
  clinicalRecordNumber: number,
  identity: { firstName: string; lastName: string; dni: string },
  createdByUserId: string | null,
): Promise<string> {
  const guestId = await insertFictitiousGuestId(clinicalRecordNumber, identity);
  return insertEpicrisis(guestId, {
    guestFirstName: identity.firstName,
    guestLastName: identity.lastName,
    guestDni: identity.dni,
    createdByUserId,
  });
}

test("RF-EPI-08: quien emitió la epicrisis la corrige desde el listado y vuelve al detalle", async ({
  page,
}) => {
  const issuerUserId = await findUserIdByEmail(FICTITIOUS_SUPER_USER.email);
  if (!issuerUserId) {
    throw new Error("Falta el usuario ficticio.");
  }
  await insertNamedEpicrisis(
    900_741,
    { firstName: "Elsa", lastName: "Corregida", dni: "30555141" },
    issuerUserId,
  );

  await page.goto("/epicrisis?buscar=30555141");
  await signIn(page);
  await page
    .getByRole("button", { name: "Acciones de Elsa Corregida" })
    .click();
  await page.getByRole("menuitem", { name: "Editar" }).click();

  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Editar epicrisis: Elsa Corregida",
    }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Sedación y comentario" }).click();
  await page
    .getByRole("textbox", { name: "Comentario" })
    .fill("Se fue con su familia.");
  await page.getByRole("button", { name: "Guardar cambios" }).click();

  await expect(
    page.getByText("Guardaste los cambios de la epicrisis."),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 1, name: "Elsa Corregida" }),
  ).toBeVisible();
  await expect(
    page.getByText(/Última modificación el .* por Ana Prueba\./),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Sedación y comentario" }).click();
  await expect(
    page.getByRole("tabpanel", { name: "Sedación y comentario" }),
  ).toContainText("Se fue con su familia.");
});

test("RF-EPI-08: quien no la emitió no ve Editar y la edición abierta por dirección lo explica", async ({
  page,
}) => {
  const epicrisisId = await insertNamedEpicrisis(
    900_742,
    { firstName: "Lidia", lastName: "Ajena", dni: "30555142" },
    null,
  );

  await page.goto(`/epicrisis/${epicrisisId}`);
  await signIn(page);
  await expect(
    page.getByText("Solo quien la emitió puede modificarla."),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Editar" })).toHaveCount(0);

  await page.goto(`/epicrisis/${epicrisisId}/editar`);
  await expect(page.getByText(NOT_ISSUER_MESSAGE)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Guardar cambios" }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Ver la epicrisis" }).click();
  await expect(page).toHaveURL(new RegExp(`/epicrisis/${epicrisisId}$`));
});
