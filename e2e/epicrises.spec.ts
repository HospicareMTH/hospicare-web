import { expect, test } from "@playwright/test";

import {
  insertEpicrisis,
  insertFictitiousGuestId,
} from "../src/modules/epicrises/test-fixtures";
import {
  createFictitiousUser,
  FICTITIOUS_SUPER_USER,
  findRoleId,
  signIn,
} from "./fixtures";

const EPICRISES_PATH = "/epicrisis";
const MOBILE_VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 375, height: 812 },
];

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.15" } });

test("RF-EPI-01: el listado muestra el estado, filtra por estado y busca por DNI con puntos", async ({
  page,
}) => {
  const activeIdentity = {
    firstName: "Rosa",
    lastName: "Cierre",
    dni: "30222111",
  };
  const annulledIdentity = {
    firstName: "Elena",
    lastName: "Anulada",
    dni: "30222112",
  };
  await insertEpicrisis(
    await insertFictitiousGuestId(900_701, activeIdentity),
    {
      guestFirstName: activeIdentity.firstName,
      guestLastName: activeIdentity.lastName,
      guestDni: activeIdentity.dni,
    },
  );
  await insertEpicrisis(
    await insertFictitiousGuestId(900_702, annulledIdentity),
    {
      guestFirstName: annulledIdentity.firstName,
      guestLastName: annulledIdentity.lastName,
      guestDni: annulledIdentity.dni,
      annulledAt: new Date(),
      annulmentReason: "Se emitió para el huésped equivocado.",
    },
  );

  await page.goto(EPICRISES_PATH);
  await signIn(page);

  await expect(
    page.getByRole("heading", { level: 1, name: "Epicrisis" }),
  ).toBeVisible();
  await expect(
    page.getByRole("row", { name: /Rosa Cierre.*Alta.*Editable/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("row", { name: /Elena Anulada.*Anulada/ }),
  ).toBeVisible();

  await page.getByRole("combobox", { name: "Filtrar por estado" }).click();
  await page.getByRole("option", { name: "Anulada" }).click();
  await expect(page).toHaveURL(/estado=anulada/);
  await expect(page.getByRole("row", { name: /Elena Anulada/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Rosa Cierre/ })).toHaveCount(0);

  await page.goto(EPICRISES_PATH);
  const searchBox = page.getByRole("searchbox", { name: "Buscar epicrisis" });
  await searchBox.fill("30.222.111");
  await searchBox.press("Enter");
  await expect(page).toHaveURL(/buscar=30\.222\.111/);
  await expect(page.getByRole("row", { name: /Rosa Cierre/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Elena Anulada/ })).toHaveCount(0);

  await searchBox.fill("Nadie Coincide");
  await searchBox.press("Enter");
  await expect(
    page.getByText("Ninguna epicrisis coincide con “Nadie Coincide”."),
  ).toBeVisible();
});

test("RF-ROL-09: sin permiso de Epicrisis no aparece el destino y la pantalla muestra acceso restringido", async ({
  page,
}) => {
  const email = "sin.epicrisis@hospicare.test";
  await createFictitiousUser(email, await findRoleId("Usuario"));

  await page.goto(EPICRISES_PATH);
  await signIn(page, FICTITIOUS_SUPER_USER.password, email);

  await expect(
    page.getByRole("heading", { level: 1, name: "Acceso restringido" }),
  ).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Epicrisis", exact: true }),
  ).toHaveCount(0);
});

for (const viewport of MOBILE_VIEWPORTS) {
  test(`RNF-15: Epicrisis está en la navegación inferior y sin desplazamiento horizontal a ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto(EPICRISES_PATH);
    await signIn(page);

    await expect(
      page
        .getByRole("navigation", { name: "Navegación principal" })
        .getByRole("link", { name: "Epicrisis" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 1, name: "Epicrisis" }),
    ).toBeVisible();
    const overflowInPixels = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflowInPixels).toBe(0);
  });
}
