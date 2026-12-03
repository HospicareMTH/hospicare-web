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

async function choosePersonalizeOption(
  page: Page,
  role: "menuitemcheckbox" | "menuitemradio",
  name: string,
) {
  await page.getByRole("button", { name: "Personalizar" }).click();
  await page.getByRole(role, { name }).click();
  await page.keyboard.press("Escape");
}

test("7.2, RF-DAS-01, RF-DAS-03, RF-DAS-04: el inicio muestra lo de hoy y guarda la vista de cada persona", async ({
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

  const activity = page.getByRole("region", { name: "Actividad de la semana" });
  await expect(activity.getByText("Evoluciones")).toBeVisible();
  await expect(activity.getByText("Indicaciones")).toBeVisible();
  await expect(activity.getByText("Entrevistas")).toHaveCount(0);
  await expect(
    page
      .getByRole("region", { name: "Huéspedes internados" })
      .getByRole("link", { name: /Irene Internada/ }),
  ).toHaveAttribute("href", `/huespedes/${guest.id}`);
  await expect(
    page.getByRole("region", { name: "Entrevistas a decidir" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Nueva entrevista" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Nuevo huésped" })).toHaveCount(
    0,
  );

  await choosePersonalizeOption(page, "menuitemradio", "Gráfico");
  await choosePersonalizeOption(
    page,
    "menuitemcheckbox",
    "Entrevistas a decidir",
  );
  await expect(
    page.getByRole("region", { name: "Entrevistas a decidir" }),
  ).toHaveCount(0);

  await page.reload();
  await expect(
    page.getByRole("table", {
      name: "Registros de cada día de los últimos 7 días",
    }),
  ).toBeAttached();
  await expect(
    page.getByRole("region", { name: "Entrevistas a decidir" }),
  ).toHaveCount(0);

  await choosePersonalizeOption(
    page,
    "menuitemcheckbox",
    "Entrevistas a decidir",
  );
  await expect(
    page.getByRole("region", { name: "Entrevistas a decidir" }),
  ).toBeVisible();
});
