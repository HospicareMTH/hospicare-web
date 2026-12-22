import { expect, test } from "@playwright/test";

import {
  createFictitiousUser,
  FICTITIOUS_SUPER_USER,
  findRoleId,
  markEmailVerified,
  signIn,
} from "./fixtures";

// Otra IP de documentación: los límites de ingreso no se comparten con otros archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.71" } });

test("RF-ACC-19, RF-ACC-20, RF-ACC-21: agrega el dispositivo, entra sin contraseña y lo quita", async ({
  page,
}) => {
  const devTools = await page.context().newCDPSession(page);
  await devTools.send("WebAuthn.enable");
  await devTools.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  const email = "norma.ficticia@hospicare.test";
  await createFictitiousUser(email, await findRoleId("Usuario"));
  await markEmailVerified(email);

  await page.goto("/usuario");
  await signIn(page, FICTITIOUS_SUPER_USER.password, email);
  await page.getByRole("button", { name: "Agregar este dispositivo" }).click();
  await page
    .getByRole("textbox", { name: "Nombre del dispositivo" })
    .fill("Mi celular");
  await page
    .getByRole("textbox", { name: "Tu contraseña" })
    .fill(FICTITIOUS_SUPER_USER.password);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("Agregaste el dispositivo.")).toBeVisible();
  await expect(
    page
      .getByRole("list", { name: "Dispositivos con huella o rostro" })
      .getByRole("listitem"),
  ).toHaveCount(1);

  await page.context().clearCookies();
  await page.goto("/usuario");
  await page
    .getByRole("button", { name: "Entrar con huella o rostro" })
    .click();
  await expect(page).toHaveURL("/usuario");
  await expect(
    page.getByRole("heading", { level: 1, name: "Mi cuenta" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Quitar Mi celular" }).click();
  await page
    .getByRole("textbox", { name: "Tu contraseña" })
    .fill(FICTITIOUS_SUPER_USER.password);
  await page.getByRole("button", { name: "Quitar dispositivo" }).click();
  await expect(page.getByText("Quitaste el dispositivo.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Quitar Mi celular" }),
  ).toHaveCount(0);
});
