import { expect, test } from "@playwright/test";

import {
  insertEpicrisis,
  insertFictitiousGuestId,
} from "../src/modules/epicrises/test-fixtures";
import {
  createFictitiousUser,
  createRoleWithPermissions,
  FICTITIOUS_SUPER_USER,
  findRoleId,
  signIn,
} from "./fixtures";

const EPICRISES_PATH = "/epicrisis";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.16" } });

async function insertNamedEpicrisis(
  clinicalRecordNumber: number,
  identity: { firstName: string; lastName: string; dni: string },
): Promise<{ guestId: string; epicrisisId: string }> {
  const guestId = await insertFictitiousGuestId(clinicalRecordNumber, identity);
  const epicrisisId = await insertEpicrisis(guestId, {
    guestFirstName: identity.firstName,
    guestLastName: identity.lastName,
    guestDni: identity.dni,
    hasConsultation: true,
    specialist: "Clínica médica",
  });
  return { guestId, epicrisisId };
}

test("RF-TAB-04, RF-EPI-02: abre la epicrisis desde el listado y la ficha avisa que el registro está cerrado", async ({
  page,
}) => {
  await insertNamedEpicrisis(900_711, {
    firstName: "Marta",
    lastName: "Detalle",
    dni: "30333111",
  });

  await page.goto(EPICRISES_PATH);
  await signIn(page);
  await page.getByRole("row", { name: /Marta Detalle/ }).dblclick();

  await expect(
    page.getByRole("heading", { level: 1, name: "Marta Detalle" }),
  ).toBeVisible();
  // Next conserva el listado oculto en la página, con sus etiquetas de estado.
  await expect(
    page.getByText("Editable", { exact: true }).filter({ visible: true }),
  ).toHaveCount(1);
  await expect(page.getByText(/^hasta el \d{2}\/\d{2}\/\d{4}/)).toBeVisible();
  await expect(page.getByText(/Emitida el .* por Ana Prueba\./)).toBeVisible();

  await page.getByRole("tab", { name: "Diagnóstico y seguimiento" }).click();
  const specialist = page.getByRole("textbox", { name: "Especialista" });
  await expect(specialist).toHaveValue("Clínica médica");
  await expect(specialist).not.toBeEditable();
  await expect(
    page.getByRole("button", { name: "Guardar cambios" }),
  ).toHaveCount(0);

  await page
    .getByRole("tab", { name: "Tratamiento y soporte domiciliario" })
    .click();
  await expect(
    page.getByRole("tabpanel", { name: "Tratamiento y soporte domiciliario" }),
  ).toContainText("Vía de hidratación");

  await page.getByRole("link", { name: "Ver huésped" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Marta Detalle" }),
  ).toBeVisible();
  await expect(
    page.getByText(/Registro cerrado por la epicrisis del .* \(Alta\)\./),
  ).toBeVisible();

  await page.getByRole("link", { name: "Ver la epicrisis" }).click();
  await expect(page).toHaveURL(/\/epicrisis\/[0-9a-f-]+$/);

  await page.getByRole("link", { name: "Volver a Epicrisis" }).click();
  await expect(page).toHaveURL(/\/epicrisis$/);
});

test("RF-ROL-09: sin permiso de ver epicrisis, la ficha avisa el cierre sin enlace", async ({
  page,
}) => {
  const { guestId } = await insertNamedEpicrisis(900_712, {
    firstName: "Nora",
    lastName: "Sinpermiso",
    dni: "30333112",
  });
  const email = "solo.huespedes@hospicare.test";
  await createRoleWithPermissions("Solo huéspedes", ["guests.records.view"]);
  await createFictitiousUser(email, await findRoleId("Solo huéspedes"));

  await page.goto(`/huespedes/${guestId}`);
  await signIn(page, FICTITIOUS_SUPER_USER.password, email);

  await expect(
    page.getByText(/Registro cerrado por la epicrisis del/),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Ver la epicrisis" }),
  ).toHaveCount(0);
});

test("RF-ROL-09: una epicrisis que no existe muestra su página propia", async ({
  page,
}) => {
  await page.goto(`${EPICRISES_PATH}/00000000-0000-4000-8000-000000000000`);
  await signIn(page);

  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "No encontramos esta epicrisis",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Ir a Epicrisis" }),
  ).toBeVisible();
});
