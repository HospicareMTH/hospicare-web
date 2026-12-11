import { expect, type Page, type Response, test } from "@playwright/test";

import { signIn } from "./fixtures";

// Otra IP de documentación: estos ingresos no comparten el límite con los demás archivos.
test.use({ extraHTTPHeaders: { "cf-connecting-ip": "203.0.113.235" } });

const CONTENT_SECURITY_POLICY_VIOLATION = "Content Security Policy";

function expectSecurityHeaders(response: Response | null) {
  const headers = response?.headers() ?? {};
  expect(headers["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("same-origin");
  expect(headers["permissions-policy"]).toContain("camera=()");
}

function collectPolicyViolations(page: Page): string[] {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes(CONTENT_SECURITY_POLICY_VIOLATION)) {
      violations.push(message.text());
    }
  });
  return violations;
}

test("CS-14, SP-06: una pantalla pública responde con las cabeceras de seguridad y la CSP no bloquea nada", async ({
  page,
}) => {
  const violations = collectPolicyViolations(page);

  const response = await page.goto("/iniciar-sesion");

  expectSecurityHeaders(response);
  await expect(page.getByRole("button", { name: "Ingresar" })).toBeVisible();
  expect(violations).toEqual([]);
});

test("CS-14, SP-06: una pantalla privada responde con las cabeceras de seguridad y la CSP no bloquea nada", async ({
  page,
}) => {
  const violations = collectPolicyViolations(page);
  await page.goto("/");
  await signIn(page);
  await expect(page).not.toHaveURL(/iniciar-sesion/);

  const response = await page.goto("/huespedes");

  expectSecurityHeaders(response);
  await expect(page.getByRole("link", { name: "Nuevo huésped" })).toBeVisible();
  expect(violations).toEqual([]);
});
