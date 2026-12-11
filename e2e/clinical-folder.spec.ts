import { expect, test } from "@playwright/test";

import { insertFictitiousGuestId } from "../src/modules/epicrises/test-fixtures";
import { FICTITIOUS_SUPER_USER, signIn } from "./fixtures";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.24" } });

const DATE_TIME_PATTERN = /\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/;

test("RF-DOC-02, RF-DOC-06, CA-18: imprime la carpeta desde la ficha y el registro de actividad muestra quién la generó y cuándo", async ({
  page,
}) => {
  const guestId = await insertFictitiousGuestId(900_801, {
    firstName: "Carla",
    lastName: "Carpeta",
    dni: "30777171",
  });

  await page.goto(`/huespedes/${guestId}`);
  await signIn(page);
  const folderPath = `/huespedes/${guestId}/carpeta`;
  const popup = page.waitForEvent("popup");
  // El Chromium de Playwright no trae visor de PDF: la ventana queda sin URL, pero el pedido sale igual.
  const popupResponse = page
    .context()
    .waitForEvent("response", (response) =>
      response.url().endsWith(folderPath),
    );
  await page.getByRole("button", { name: "Imprimir carpeta" }).click();
  await popup;
  const openedFolder = await popupResponse;
  expect(openedFolder.status()).toBe(200);
  expect(openedFolder.headers()["content-type"]).toBe("application/pdf");

  const response = await page.request.get(folderPath);

  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("application/pdf");
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");

  await page.goto("/admin/actividad");
  const search = page.getByRole("searchbox", {
    name: "Buscar acción o persona",
  });
  await search.fill("carpeta impresa");
  await search.press("Enter");
  const printedRow = page.getByRole("row", { name: /Carpeta impresa/ }).first();
  await expect(printedRow).toContainText(FICTITIOUS_SUPER_USER.name);
  await expect(printedRow).toContainText(DATE_TIME_PATTERN);
  await expect(
    printedRow.getByRole("cell", { name: "Huésped", exact: true }),
  ).toBeVisible();
});

test("RF-MAN-02: el manual explica la carpeta del huésped", async ({
  page,
}) => {
  await page.goto("/documentacion");
  await signIn(page);

  await page
    .getByRole("navigation", { name: "Secciones del manual" })
    .getByRole("link", { name: "Carpeta del huésped" })
    .click();

  await expect(
    page.getByRole("heading", { level: 2, name: "Carpeta del huésped" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Imprimir la carpeta" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Anexos" })).toBeVisible();
});

test("RF-DOC-02: el listado ofrece imprimir la carpeta de cada huésped", async ({
  page,
}) => {
  await insertFictitiousGuestId(900_802, {
    firstName: "Lucio",
    lastName: "Listado",
    dni: "30777172",
  });

  await page.goto("/huespedes?buscar=30777172");
  await signIn(page);
  await page.getByRole("button", { name: "Acciones de Lucio Listado" }).click();

  await expect(
    page.getByRole("menuitem", { name: "Imprimir carpeta" }),
  ).toBeVisible();
});
