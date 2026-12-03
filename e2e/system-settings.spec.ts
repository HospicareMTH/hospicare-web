import { expect, test } from "@playwright/test";

import {
  createFictitiousUser,
  createRoleWithPermissions,
  FICTITIOUS_SUPER_USER,
  findRoleId,
  signIn,
} from "./fixtures";

const SYSTEM_SETTINGS_PATH = "/admin/configuracion";

// Otra IP de documentación: estos ingresos no comparten el límite de 5 por minuto con las demás pruebas.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.250" } });

test("RF-CFG-04, RN-20: Administración sube el último número, ve el próximo y el cambio queda registrado", async ({
  page,
}) => {
  await page.goto(SYSTEM_SETTINGS_PATH);
  await signIn(page);
  await expect(
    page
      .getByRole("navigation", { name: "Secciones de Administración" })
      .getByRole("link", { name: "Configuración" }),
  ).toHaveAttribute("aria-current", "page");

  const field = page.getByRole("textbox", { name: /Último número asignado/ });
  const currentNumber = Number(await field.inputValue());
  const nextNumber = currentNumber + 100;
  await field.fill(String(nextNumber));
  await page.getByRole("button", { name: "Guardar número" }).click();

  const dialog = page.getByRole("alertdialog", {
    name: `¿Guardar el número ${nextNumber}?`,
  });
  await expect(dialog).toContainText(
    `Después no vas a poder volver a un número menor que ${nextNumber}.`,
  );
  await dialog.getByRole("button", { name: "Guardar número" }).click();

  await expect(
    page.getByText(`Guardaste el número ${nextNumber}.`),
  ).toBeVisible();
  await expect(field).toHaveValue(String(nextNumber));
  await expect(
    page.getByText(
      `El próximo huésped va a recibir el número ${nextNumber + 1}.`,
    ),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Número de historia clínica" })
      .getByText(`Última modificación: ${FICTITIOUS_SUPER_USER.name}`),
  ).toBeVisible();

  await field.fill(String(currentNumber));
  await page.getByRole("button", { name: "Guardar número" }).click();
  await expect(
    page.getByText(
      `El número no puede ser menor que ${nextNumber}, el último que ya se asignó.`,
    ),
  ).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

test("RF-CFG-01, RN-20: Administración cambia la ventana de edición de epicrisis sin tocar la de evoluciones", async ({
  page,
}) => {
  await page.goto(SYSTEM_SETTINGS_PATH);
  await signIn(page);
  const epicrisisSection = page.getByRole("region", {
    name: "Ventana de edición de epicrisis",
  });
  const evolutionSection = page.getByRole("region", {
    name: "Ventana de edición de evoluciones diarias",
  });
  await expect(
    epicrisisSection.getByText(
      "Pasado ese tiempo queda firme y el registro del huésped sigue bloqueado.",
      { exact: false },
    ),
  ).toBeVisible();
  const evolutionAmount = await evolutionSection
    .getByRole("textbox", { name: "Cantidad" })
    .inputValue();

  await epicrisisSection.getByRole("textbox", { name: "Cantidad" }).fill("3");
  await epicrisisSection.getByRole("combobox", { name: "Unidad" }).click();
  await page.getByRole("option", { name: "Días" }).click();
  await epicrisisSection
    .getByRole("button", { name: "Guardar ventana" })
    .click();
  await expect(
    page.getByText("Guardaste la ventana de edición."),
  ).toBeVisible();
  await expect(epicrisisSection).toContainText(
    `Última modificación: ${FICTITIOUS_SUPER_USER.name}`,
  );

  await page.reload();
  await expect(
    epicrisisSection.getByRole("textbox", { name: "Cantidad" }),
  ).toHaveValue("3");
  await expect(
    evolutionSection.getByRole("textbox", { name: "Cantidad" }),
  ).toHaveValue(evolutionAmount);

  await epicrisisSection.getByRole("textbox", { name: "Cantidad" }).fill("24");
  await epicrisisSection.getByRole("combobox", { name: "Unidad" }).click();
  await page.getByRole("option", { name: "Horas" }).click();
  await epicrisisSection
    .getByRole("button", { name: "Guardar ventana" })
    .click();
  await expect(
    page.getByText("Guardaste la ventana de edición."),
  ).toBeVisible();
});

test("RF-CFG-06, RN-20: Administración cambia la plantilla de indicaciones y el cambio queda firmado", async ({
  page,
}) => {
  await page.goto(SYSTEM_SETTINGS_PATH);
  await signIn(page);
  const templateSection = page.getByRole("region", {
    name: "Plantilla de indicaciones",
  });
  const templateField = templateSection.getByRole("textbox", {
    name: "Texto de la plantilla",
  });
  const initialTemplate = await templateField.inputValue();
  expect(initialTemplate.startsWith("GENERALES:")).toBe(true);

  await templateField.fill("GENERALES:\n1. Indicación ficticia de prueba.");
  await expect(
    templateSection.getByText("44 de 10.000 caracteres"),
  ).toBeVisible();
  await templateSection
    .getByRole("button", { name: "Guardar plantilla" })
    .click();
  await expect(
    page.getByText("Guardaste la plantilla de indicaciones."),
  ).toBeVisible();
  await expect(templateSection).toContainText(
    `Última modificación: ${FICTITIOUS_SUPER_USER.name}`,
  );

  await page.reload();
  await expect(templateField).toHaveValue(
    "GENERALES:\n1. Indicación ficticia de prueba.",
  );

  await templateField.fill(initialTemplate);
  await templateSection
    .getByRole("button", { name: "Guardar plantilla" })
    .click();
  await expect(
    page.getByText("Guardaste la plantilla de indicaciones."),
  ).toBeVisible();
});

test("RF-ROL-09: con permiso de ver solamente, el número se muestra sin formulario", async ({
  page,
}) => {
  const email = "configuracion.lectura@hospicare.test";
  await createRoleWithPermissions("Configuración solo lectura", [
    "admin.system_settings.view",
  ]);
  await createFictitiousUser(
    email,
    await findRoleId("Configuración solo lectura"),
  );

  await page.goto(SYSTEM_SETTINGS_PATH);
  await signIn(page, FICTITIOUS_SUPER_USER.password, email);

  await expect(
    page.getByRole("heading", { level: 2, name: "Número de historia clínica" }),
  ).toBeVisible();
  await expect(page.getByText("Último número asignado")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Guardar número" }),
  ).toHaveCount(0);
});

test("RF-ROL-09: sin permiso, Configuración no figura y la pantalla muestra acceso restringido", async ({
  page,
}) => {
  const email = "sin.configuracion@hospicare.test";
  await createFictitiousUser(email, await findRoleId("Usuario"));

  await page.goto(SYSTEM_SETTINGS_PATH);
  await signIn(page, FICTITIOUS_SUPER_USER.password, email);

  await expect(
    page.getByRole("heading", { level: 1, name: "Acceso restringido" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Configuración" })).toHaveCount(
    0,
  );
});
