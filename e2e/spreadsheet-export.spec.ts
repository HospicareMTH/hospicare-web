import { expect, test } from "@playwright/test";

import {
  createFictitiousUser,
  createRoleWithPermissions,
  FICTITIOUS_SUPER_USER,
  signIn,
} from "./fixtures";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.116" } });

const FILE_DATE = /\d{4}-\d{2}-\d{2}\.xlsx$/;

test("RF-HUE-01, RF-TAB-02, 7.2: exporta los huéspedes a Excel y Reportes cuenta la exportación", async ({
  page,
}) => {
  await page.goto("/huespedes");
  await signIn(page);

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar a Excel" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(
    new RegExp(`^huespedes-${FILE_DATE.source}`),
  );

  await page.goto("/reportes");
  const report = page.getByRole("region", { name: "Accesos" });
  await expect(
    report.getByRole("row", {
      name: /^Exportaciones a Excel en los últimos 7 días [1-9]\d*$/,
    }),
  ).toBeVisible();
});

test("RF-LOG-02, RF-TAB-02: exporta el registro de actividad a Excel", async ({
  page,
}) => {
  await page.goto("/admin/actividad");
  await signIn(page);

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar a Excel" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(
    new RegExp(`^registro-de-actividad-${FILE_DATE.source}`),
  );
});

test("RN-14, RF-TAB-02: sin el permiso de exportar no aparece el botón", async ({
  page,
}) => {
  const email = "sin.exportar@hospicare.test";
  const roleId = await createRoleWithPermissions("Ve huéspedes sin exportar", [
    "guests.records.view",
  ]);
  await createFictitiousUser(email, roleId);

  await page.goto("/huespedes");
  await signIn(page, FICTITIOUS_SUPER_USER.password, email);

  await expect(
    page.getByRole("searchbox", { name: "Buscar huéspedes" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Exportar a Excel" }),
  ).toHaveCount(0);
});
