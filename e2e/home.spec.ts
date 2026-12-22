import { expect, type Page, test } from "@playwright/test";

import { insertGuest } from "../src/modules/guests/test-fixtures";
import {
  createFictitiousUser,
  createRoleWithPermissions,
  FICTITIOUS_SUPER_USER,
  signIn,
} from "./fixtures";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.120" } });

async function choosePersonalizeOption(page: Page, name: string) {
  await page.getByRole("button", { name: "Personalizar" }).click();
  await page.getByRole("menuitemcheckbox", { name }).click();
  await page.keyboard.press("Escape");
}

test("7.2, RF-DAS-01, RF-DAS-03: el inicio muestra lo de hoy y guarda la vista de cada persona", async ({
  page,
}) => {
  const [guest] = await insertGuest({
    clinicalRecordNumber: 900_951,
    firstName: "Irene",
    lastName: "Internada",
  });
  if (!guest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  const email = "inicio.personalizado@hospicare.test";
  const roleId = await createRoleWithPermissions("Inicio personalizado", [
    "dashboard.clinical_follow_up.view",
    "guests.records.view",
    "admissions.interviews.view",
    "admissions.interviews.create",
  ]);
  await createFictitiousUser(email, roleId);

  await page.goto("/");
  await signIn(page, FICTITIOUS_SUPER_USER.password, email);

  await expect(
    page.getByRole("heading", { level: 2, name: "Actividad de la semana" }),
  ).toHaveCount(0);
  await expect(
    page
      .getByRole("region", { name: "Huéspedes internados" })
      .getByRole("link", { name: /Irene Internada/ }),
  ).toHaveAttribute("href", `/huespedes/${guest.id}`);
  await expect(
    page.getByRole("region", { name: "Entrevistas pendientes" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Nueva entrevista" }),
  ).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Nuevo huésped" })).toHaveCount(
    0,
  );

  await choosePersonalizeOption(page, "Entrevistas pendientes");
  await expect(
    page.getByRole("region", { name: "Entrevistas pendientes" }),
  ).toHaveCount(0);

  await page.reload();
  await expect(
    page.getByRole("region", { name: "Entrevistas pendientes" }),
  ).toHaveCount(0);

  await choosePersonalizeOption(page, "Entrevistas pendientes");
  await expect(
    page.getByRole("region", { name: "Entrevistas pendientes" }),
  ).toBeVisible();
});
