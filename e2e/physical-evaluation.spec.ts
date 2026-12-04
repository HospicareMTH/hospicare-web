import { expect, type Locator, type Page, test } from "@playwright/test";

import { insertGuest } from "../src/modules/guests/test-fixtures";
import { signIn } from "./fixtures";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.55" } });

const ESAS_SYMPTOMS = [
  "Dolor",
  "Cansancio",
  "Náuseas",
  "Depresión",
  "Ansiedad",
  "Somnolencia",
  "Apetito",
  "Disnea",
  "Dificultad para dormir",
  "Bienestar",
];

async function insertNamedGuest(
  clinicalRecordNumber: number,
  firstName: string,
): Promise<string> {
  const [guest] = await insertGuest({
    clinicalRecordNumber,
    firstName,
    lastName: "Examinada",
    dni: "37111222",
  });
  if (!guest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  return guest.id;
}

function physicalSection(page: Page): Locator {
  return page.getByRole("region", { name: "Evaluación física de ingreso" });
}

function chosenScore(page: Page, symptom: string): Locator {
  return page
    .getByRole("radiogroup", { name: symptom, exact: true })
    .getByRole("radio", { checked: true });
}

async function chooseScore(page: Page, symptom: string, score: string) {
  await page
    .getByRole("radiogroup", { name: symptom, exact: true })
    .getByRole("radio", { name: score, exact: true })
    .click();
}

async function chooseAllScores(page: Page, painScore: string) {
  await chooseScore(page, "Dolor", painScore);
  for (const symptom of ESAS_SYMPTOMS.slice(1)) {
    await chooseScore(page, symptom, "0, Nada");
  }
}

test("RF-FIS-01, RF-FIS-02, RF-HUE-04: se carga en su pantalla y se consulta en Evaluaciones", async ({
  page,
}) => {
  const guestId = await insertNamedGuest(900_401, "Quiteria");

  await page.goto(`/huespedes/${guestId}?pestana=evaluaciones`);
  await signIn(page);
  const section = physicalSection(page);
  await expect(section).toContainText(
    "Todavía no se cargó la evaluación física de ingreso.",
  );
  await section
    .getByRole("link", { name: "Cargar evaluación física de ingreso" })
    .click();

  await expect(page).toHaveURL(
    new RegExp(`/huespedes/${guestId}/evaluacion-fisica$`),
  );
  await expect(
    page.getByText("Quiteria Examinada · Historia clínica N.° 900401"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Guardar evaluación" }).click();
  await expect(
    page.getByText("Hay datos para corregir. Revisá los campos marcados."),
  ).toBeVisible();
  await expect(
    page.getByRole("radiogroup", { name: "Dolor", exact: true }),
  ).toHaveAttribute("aria-invalid", "true");

  await chooseAllScores(page, "6, Bastante");
  await page
    .getByRole("textbox", { name: "Causa", exact: true })
    .fill("Tumoral");
  await page
    .getByRole("textbox", { name: "Localización", exact: true })
    .fill("Lumbar");
  await page
    .getByRole("textbox", { name: "Intensidad", exact: true })
    .fill("Moderada");
  await page
    .getByRole("textbox", { name: "Tipo", exact: true })
    .fill("Punzante");
  await page
    .getByRole("radiogroup", { name: "Úlceras por presión" })
    .getByRole("radio", { name: "Sí" })
    .click();
  await page
    .getByRole("radiogroup", { name: "Estadio" })
    .getByRole("radio", { name: "II", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Lugar de las úlceras" })
    .fill("Sacro");
  await page.getByRole("button", { name: "Guardar evaluación" }).click();

  await expect(
    page.getByText("Evaluación física de ingreso cargada."),
  ).toBeVisible();
  await expect(page).toHaveURL(
    new RegExp(`/huespedes/${guestId}/evaluacion-fisica$`),
  );
  await expect(chosenScore(page, "Dolor")).toHaveAccessibleName("6, Bastante");
  await expect(
    page.getByRole("textbox", { name: "Causa", exact: true }),
  ).toHaveValue("Tumoral");
  await expect(
    page.getByRole("textbox", { name: "Causa", exact: true }),
  ).toHaveAttribute("readonly");
  await expect(chosenScore(page, "Estadio")).toHaveAccessibleName("II");
  await expect(
    page.getByRole("button", { name: "Guardar evaluación" }),
  ).toHaveCount(0);

  await page.getByRole("link", { name: "Ver el huésped" }).click();
  await expect(section).toContainText("Fecha de la evaluación:");
  await expect(section).toContainText("Cargada el");
  await expect(
    section.getByRole("link", { name: "Cargar evaluación física de ingreso" }),
  ).toHaveCount(0);
  await section.getByRole("link", { name: "Ver la evaluación" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/huespedes/${guestId}/evaluacion-fisica$`),
  );
});

test("RN-12, RF-FIS-02: al modificarla sin dolor se descartan los datos del dolor", async ({
  page,
}) => {
  const guestId = await insertNamedGuest(900_402, "Rosalía");

  await page.goto(`/huespedes/${guestId}/evaluacion-fisica`);
  await signIn(page);
  await chooseAllScores(page, "3");
  await page.getByRole("textbox", { name: "Causa", exact: true }).fill("Ósea");
  await page
    .getByRole("textbox", { name: "Localización", exact: true })
    .fill("Cadera");
  await page
    .getByRole("textbox", { name: "Intensidad", exact: true })
    .fill("Leve");
  await page.getByRole("textbox", { name: "Tipo", exact: true }).fill("Sordo");
  await page.getByRole("button", { name: "Guardar evaluación" }).click();
  await expect(
    page.getByRole("textbox", { name: "Causa", exact: true }),
  ).toHaveValue("Ósea");

  await page.getByRole("link", { name: "Modificar" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/huespedes/${guestId}/evaluacion-fisica/editar$`),
  );
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Modificar evaluación física de ingreso",
    }),
  ).toBeVisible();
  await chooseScore(page, "Dolor", "0, Nada");
  await expect(
    page.getByRole("textbox", { name: "Causa", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Guardar cambios" }).click();

  await expect(page.getByText("Guardaste los cambios.")).toBeVisible();
  await expect(page).toHaveURL(
    new RegExp(`/huespedes/${guestId}/evaluacion-fisica$`),
  );
  await expect(chosenScore(page, "Dolor")).toHaveAccessibleName("0, Nada");
  await expect(page.getByText("Sin dolor en la ESAS.")).toBeVisible();
  await expect(page.getByText(/Última modificación el/)).toBeVisible();

  await page.getByRole("link", { name: "Modificar" }).click();
  await page.getByRole("link", { name: "Cancelar" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/huespedes/${guestId}/evaluacion-fisica$`),
  );
});
