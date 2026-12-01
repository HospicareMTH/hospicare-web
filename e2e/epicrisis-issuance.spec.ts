import { expect, type Page, test } from "@playwright/test";

import {
  insertEpicrisis,
  insertFictitiousGuestId,
} from "../src/modules/epicrises/test-fixtures";
import { signIn } from "./fixtures";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.17" } });

async function choose(page: Page, groupName: string, optionName: string) {
  await page
    .getByRole("radiogroup", { name: groupName })
    .getByRole("radio", { name: optionName, exact: true })
    .click();
}

async function fillRequiredFields(page: Page) {
  await choose(page, "Motivo", "Alta");
  await page.getByRole("tab", { name: "Diagnóstico y seguimiento" }).click();
  await choose(page, "Conocimiento del diagnóstico", "Sí");
  await page
    .getByRole("tab", { name: "Tratamiento y soporte domiciliario" })
    .click();
  await choose(page, "Vía de hidratación", "Oral");
}

test("RF-EPI-02, RF-EPI-07: emite desde la ficha, pide confirmación y cierra el registro", async ({
  page,
}) => {
  const guestId = await insertFictitiousGuestId(900_721, {
    firstName: "Teresa",
    lastName: "Emision",
    dni: "30444111",
  });

  await page.goto(`/huespedes/${guestId}`);
  await signIn(page);
  await page.getByRole("link", { name: "Emitir epicrisis" }).click();

  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Emitir epicrisis: Teresa Emision",
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Emitir epicrisis" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Emitir epicrisis" })
    .click();
  await expect(
    page.getByText("Hay datos para corregir. Revisá las secciones marcadas."),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Cierre, tiene datos para corregir" }),
  ).toBeVisible();

  await fillRequiredFields(page);
  await page.getByRole("button", { name: "Emitir epicrisis" }).click();
  const dialog = page.getByRole("alertdialog", {
    name: "¿Emitir la epicrisis de Teresa Emision?",
  });
  await expect(dialog).toContainText("El registro del huésped queda cerrado");
  await dialog.getByRole("button", { name: "Emitir epicrisis" }).click();

  await expect(page.getByText("Emitiste la epicrisis.")).toBeVisible();
  await expect(page).toHaveURL(/\/epicrisis\/[0-9a-f-]+$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Teresa Emision" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Ver huésped" }).click();
  await expect(
    page.getByText(/Registro cerrado por la epicrisis del .* \(Alta\)\./),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Emitir epicrisis" }),
  ).toHaveCount(0);
});

test("RF-EPI-02: desde el listado se elige el huésped por su DNI", async ({
  page,
}) => {
  await insertFictitiousGuestId(900_722, {
    firstName: "Irene",
    lastName: "Selector",
    dni: "30444112",
  });

  await page.goto("/epicrisis");
  await signIn(page);
  await page.getByRole("link", { name: "Emitir epicrisis" }).click();
  await page.getByRole("combobox", { name: "Huésped" }).click();
  await page
    .getByPlaceholder("Nombre, DNI o número de historia clínica")
    .fill("30.444.112");
  await page.getByRole("option", { name: /Irene Selector/ }).click();

  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Emitir epicrisis: Irene Selector",
    }),
  ).toBeVisible();
  await expect(page).toHaveURL(/huesped=/);
});

test("CA-13: con una epicrisis activa se abre la existente en lugar de emitir otra", async ({
  page,
}) => {
  const guestId = await insertFictitiousGuestId(900_723, {
    firstName: "Olga",
    lastName: "Existente",
    dni: "30444113",
  });
  const epicrisisId = await insertEpicrisis(guestId, {
    guestFirstName: "Olga",
    guestLastName: "Existente",
    guestDni: "30444113",
  });

  await page.goto(`/epicrisis/nueva?huesped=${guestId}`);
  await signIn(page);

  await expect(page).toHaveURL(new RegExp(`/epicrisis/${epicrisisId}$`));
  await expect(
    page.getByRole("heading", { level: 1, name: "Olga Existente" }),
  ).toBeVisible();
});
