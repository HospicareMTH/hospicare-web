import { expect, test } from "@playwright/test";

import {
  createFictitiousUser,
  createRoleWithPermissions,
  FICTITIOUS_SUPER_USER,
  signIn,
} from "./fixtures";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.110" } });

test("RF-DAS-02: el reporte Calidad de datos muestra las opciones activas y enlaza al catálogo", async ({
  page,
}) => {
  await page.goto("/reportes");
  await signIn(page);

  const report = page.getByRole("region", { name: "Calidad de datos" });
  await expect(report.getByRole("row", { name: /Religión 7/ })).toBeVisible();
  await expect(
    report.getByRole("row", { name: /Lugar de metástasis 0/ }),
  ).toBeVisible();

  await report.getByRole("link", { name: "Religión" }).click();
  await expect(page).toHaveURL(/catalogo=religion/);
});

test("RF-DAS-02, 7.2: el reporte Calidad de datos muestra los adjuntos clínicos vigentes", async ({
  page,
}) => {
  await page.goto("/reportes");
  await signIn(page);

  const report = page.getByRole("region", { name: "Calidad de datos" });
  await expect(
    report.getByText(
      "Obra social cargada, adjuntos clínicos vigentes y opciones activas por catálogo.",
    ),
  ).toBeVisible();
  await expect(
    report.getByRole("columnheader", { name: "Adjuntos clínicos" }),
  ).toBeVisible();
  await expect(
    report.getByRole("row", { name: /^Entrevistas \d+$/ }),
  ).toBeVisible();
  await expect(
    report.getByRole("row", { name: /^Evaluaciones físicas de ingreso \d+$/ }),
  ).toBeVisible();
  await expect(report.getByRole("row", { name: /^Total \d+$/ })).toBeVisible();
});

test("CA-20, RF-DAS-01: un rol sin permisos de reportes no abre Reportes y su inicio no muestra datos", async ({
  page,
}) => {
  const email = "sin.reportes@hospicare.test";
  const roleId = await createRoleWithPermissions("Sin reportes", [
    "admin.religion_options.view",
  ]);
  await createFictitiousUser(email, roleId);

  await page.goto("/reportes");
  await signIn(page, FICTITIOUS_SUPER_USER.password, email);

  await expect(
    page.getByRole("heading", { name: "Acceso restringido" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Calidad de datos" }),
  ).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Reportes" })).toHaveCount(0);

  await page.goto("/");
  await expect(
    page.getByText("No hay nada para mostrar en el inicio con tus permisos."),
  ).toBeVisible();
});

test("RF-DAS-02, 7.2: el reporte Epicrisis muestra sus indicadores y enlaza al listado", async ({
  page,
}) => {
  await page.goto("/reportes");
  await signIn(page);

  const report = page.getByRole("region", { name: "Epicrisis" });
  await expect(report.getByText("Activas", { exact: true })).toBeVisible();
  await expect(
    report.getByText("Emitidas en los últimos 7 días", { exact: true }),
  ).toBeVisible();
  await expect(
    report.getByText("Anuladas en total", { exact: true }),
  ).toBeVisible();

  await report.getByRole("link", { name: "Ver epicrisis" }).click();
  await expect(page).toHaveURL(/\/epicrisis$/);
});
