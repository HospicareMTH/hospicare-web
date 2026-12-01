import { expect, test } from "@playwright/test";
import { sql } from "drizzle-orm";

import {
  insertEpicrisis,
  insertFictitiousGuestId,
} from "../src/modules/epicrises/test-fixtures";
import { getDatabase } from "../src/platform/database/client";
import { signIn } from "./fixtures";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
const CLIENT_IP = "203.0.113.21";

test.use({ extraHTTPHeaders: { "cf-connecting-ip": CLIENT_IP } });

async function countPrints(epicrisisId: string): Promise<number> {
  const result = await getDatabase().execute<{ total: number }>(
    sql`select count(*)::int as total from audit_log
        where resource_id = ${epicrisisId} and action = 'epicrisis.printed'`,
  );
  return result.rows[0]?.total ?? 0;
}

test("RF-EPI-10, RF-DOC-01, RNF-06: imprime la epicrisis desde el detalle, sin caché y con registro", async ({
  page,
}) => {
  const guestId = await insertFictitiousGuestId(900_761, {
    firstName: "Paula",
    lastName: "Impresa",
    dni: "30777161",
  });
  const epicrisisId = await insertEpicrisis(guestId, {
    guestFirstName: "Paula",
    guestLastName: "Impresa",
    guestDni: "30777161",
  });

  await page.goto(`/epicrisis/${epicrisisId}`);
  await signIn(page);
  const printLink = page.getByRole("link", { name: "Imprimir" });
  await expect(printLink).toHaveAttribute("target", "_blank");
  const pdfPath = await printLink.getAttribute("href");
  expect(pdfPath).toBe(`/epicrisis/${epicrisisId}/pdf`);

  const response = await page.request.get(`/epicrisis/${epicrisisId}/pdf`);

  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("application/pdf");
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
  await expect.poll(() => countPrints(epicrisisId)).toBe(1);

  await page.goto("/epicrisis?buscar=30777161");
  await page.getByRole("button", { name: "Acciones de Paula Impresa" }).click();
  await expect(page.getByRole("menuitem", { name: "Imprimir" })).toBeVisible();
});
