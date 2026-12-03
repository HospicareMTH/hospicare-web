import { expect, test } from "@playwright/test";

import { findUserIdByEmail } from "../src/modules/access/auth/repository";
import { insertGuest } from "../src/modules/guests/test-fixtures";
import { registerMedicalOrder } from "../src/modules/medical-orders/service";
import {
  createFictitiousUser,
  createRoleWithPermissions,
  FICTITIOUS_SUPER_USER,
  signIn,
} from "./fixtures";

const ADDED_LINE = "Control ficticio de signos vitales cada 6 horas.";
const READ_ONLY_ORDER_TEXT = "GENERALES:\n1. Indicación ficticia ya cargada.";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.66" } });

async function insertNamedGuest(
  clinicalRecordNumber: number,
  firstName: string,
): Promise<string> {
  const [guest] = await insertGuest({
    clinicalRecordNumber,
    firstName,
    lastName: "Indicada",
    dni: "38111333",
  });
  if (!guest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  return guest.id;
}

function hasHiddenOverflow(element: HTMLElement): boolean {
  return element.scrollHeight > element.clientHeight;
}

test("RF-IND-01, RF-IND-02, RF-IND-03, RF-IND-07: registra una indicación desde la plantilla y la muestra recortada", async ({
  page,
}) => {
  const guestId = await insertNamedGuest(900_901, "Celia");

  await page.goto(`/huespedes/${guestId}`);
  await signIn(page);
  await page.getByRole("tab", { name: "Indicaciones" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/huespedes/${guestId}\\?pestana=indicaciones$`),
  );
  await expect(
    page.getByText("Todavía no hay indicaciones registradas."),
  ).toBeVisible();

  await page.getByRole("button", { name: "Nueva indicación" }).click();
  const field = page.getByRole("textbox", { name: "Nueva indicación" });
  await expect(field).toHaveValue(/^GENERALES:/);
  await expect(page.getByText(/^Se firma como/)).toHaveText(
    "Se firma como Super user.",
  );
  const templateText = await field.inputValue();

  await field.fill("Corta");
  await page.getByRole("button", { name: "Registrar indicación" }).click();
  await expect(
    page.getByText("La indicación debe tener al menos 10 caracteres."),
  ).toBeVisible();
  await expect(field).toHaveValue("Corta");

  await field.fill(`${templateText}\n${ADDED_LINE}`);
  await page.getByRole("button", { name: "Registrar indicación" }).click();

  await expect(page.getByText("Indicación registrada.")).toBeVisible();
  await expect(field).toHaveCount(0);
  const medicalOrder = page
    .getByRole("listitem")
    .filter({ hasText: ADDED_LINE });
  await expect(medicalOrder).toContainText("Ana Prueba · Super user");
  const orderText = medicalOrder.getByText(ADDED_LINE);
  await expect(orderText).toHaveAttribute("data-state", "closed");
  expect(await orderText.evaluate(hasHiddenOverflow)).toBe(true);

  await medicalOrder.getByRole("button", { name: "Mostrar completa" }).click();
  await expect(
    medicalOrder.getByRole("button", { name: "Mostrar menos" }),
  ).toHaveAttribute("aria-expanded", "true");
  await expect(orderText).toHaveAttribute("data-state", "open");
  expect(await orderText.evaluate(hasHiddenOverflow)).toBe(false);
});

test("CA-24, RN-14, RF-IND-08: con permiso de ver y sin permiso de crear, consulta e imprime las indicaciones sin acciones de carga", async ({
  page,
}) => {
  const guestId = await insertNamedGuest(900_902, "Dora");
  const superUserId = await findUserIdByEmail(FICTITIOUS_SUPER_USER.email);
  if (!superUserId) {
    throw new Error("Falta el Super user ficticio en la base de pruebas.");
  }
  await registerMedicalOrder(superUserId, guestId, READ_ONLY_ORDER_TEXT);
  const email = "solo.indicaciones@hospicare.test";
  const roleId = await createRoleWithPermissions("Solo ver indicaciones", [
    "guests.records.view",
    "guests.medical_orders.view",
  ]);
  await createFictitiousUser(email, roleId);

  await page.goto(`/huespedes/${guestId}?pestana=indicaciones`);
  await signIn(page, FICTITIOUS_SUPER_USER.password, email);

  await expect(page.getByRole("tab", { name: "Indicaciones" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(
    page.getByText("Indicación ficticia ya cargada.", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Nueva indicación" }),
  ).toHaveCount(0);

  const printLink = page.getByRole("link", { name: "Imprimir" });
  await expect(printLink).toHaveAttribute("target", "_blank");
  const pdfPath = await printLink.getAttribute("href");
  if (!pdfPath) {
    throw new Error("Falta la ruta del PDF de la indicación.");
  }
  const pdfResponse = await page.request.get(pdfPath);
  expect(pdfResponse.status()).toBe(200);
  expect(pdfResponse.headers()["content-type"]).toBe("application/pdf");
});
