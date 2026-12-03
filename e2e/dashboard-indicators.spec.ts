import { expect, test } from "@playwright/test";

import { signIn } from "./fixtures";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.115" } });

test("RF-DAS-02, 7.2: Reportes abre con el reporte Operación general", async ({
  page,
}) => {
  await page.goto("/reportes");
  await signIn(page);

  const report = page.getByRole("region", { name: "Operación general" });
  await expect(
    report.getByRole("row", { name: /^Huéspedes en internación \d+$/ }),
  ).toBeVisible();
  await expect(
    report.getByRole("row", {
      name: /^Entrevistas pendientes de decisión \d+$/,
    }),
  ).toBeVisible();
  await expect(
    report.getByRole("row", {
      name: /^Registros clínicos cargados en los últimos 7 días \d+$/,
    }),
  ).toBeVisible();
});

test("RF-DAS-02, 7.2: Calidad de datos muestra la obra social cargada en entrevistas y huéspedes", async ({
  page,
}) => {
  await page.goto("/reportes");
  await signIn(page);

  const report = page.getByRole("region", { name: "Calidad de datos" });
  await expect(
    report.getByRole("columnheader", { name: "Obra social cargada" }),
  ).toBeVisible();
  await expect(
    report.getByRole("row", {
      name: /^Entrevistas vigentes (\d+ de \d+ \(\d+\s%\)|Sin entrevistas)$/,
    }),
  ).toBeVisible();
  await expect(
    report.getByRole("row", {
      name: /^Huéspedes vigentes (\d+ de \d+ \(\d+\s%\)|Sin huéspedes)$/,
    }),
  ).toBeVisible();
});
