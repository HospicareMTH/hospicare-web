// @vitest-environment node

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { REQUESTED_PATH_HEADER } from "@/modules/access";

import { proxy } from "./proxy";

const SITE_ORIGIN = "http://localhost:3000";
const STORAGE_ENDPOINT = "https://almacenamiento.ejemplo.test/bucket";
const STORAGE_ORIGIN = "https://almacenamiento.ejemplo.test";
const SESSION_COOKIE = "better-auth.session_token=sesion-ficticia";
const REDIRECT_STATUS = 307;
const MIDDLEWARE_NEXT_HEADER = "x-middleware-next";
const MIDDLEWARE_REQUEST_HEADER_PREFIX = "x-middleware-request-";

function buildRequest(path: string, cookie?: string): NextRequest {
  return new NextRequest(`${SITE_ORIGIN}${path}`, {
    headers: cookie ? { cookie } : {},
  });
}

function expectSecurityHeaders(headers: Headers) {
  expect(headers.get("Content-Security-Policy")).toContain(
    "frame-ancestors 'none'",
  );
  expect(headers.get("Content-Security-Policy")).toContain(
    `connect-src 'self' ${STORAGE_ORIGIN}`,
  );
  expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(headers.get("Referrer-Policy")).toBe("same-origin");
  expect(headers.get("Permissions-Policy")).toContain("camera=()");
}

describe("proxy", () => {
  beforeEach(() => {
    vi.stubEnv("STORAGE_ENDPOINT", STORAGE_ENDPOINT);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("SP-06: agrega las cabeceras de seguridad a una pantalla pública sin pedir sesión", () => {
    const response = proxy(buildRequest("/iniciar-sesion"));

    expect(response.headers.get(MIDDLEWARE_NEXT_HEADER)).toBe("1");
    expectSecurityHeaders(response.headers);
  });

  it("SP-06: agrega las cabeceras de seguridad a la API sin pedir sesión", () => {
    const response = proxy(buildRequest("/api/health"));

    expect(response.headers.get(MIDDLEWARE_NEXT_HEADER)).toBe("1");
    expectSecurityHeaders(response.headers);
  });

  it("SP-06: agrega las cabeceras de seguridad al redirigir una pantalla privada sin sesión", () => {
    const response = proxy(buildRequest("/huespedes?pagina=2"));

    expect(response.status).toBe(REDIRECT_STATUS);
    expect(response.headers.get("location")).toBe(
      `${SITE_ORIGIN}/iniciar-sesion?redirectTo=%2Fhuespedes%3Fpagina%3D2`,
    );
    expectSecurityHeaders(response.headers);
  });

  it("SP-06: agrega las cabeceras de seguridad a una pantalla privada con sesión y le pasa la ruta pedida", () => {
    const response = proxy(buildRequest("/huespedes?pagina=2", SESSION_COOKIE));

    expect(response.headers.get(MIDDLEWARE_NEXT_HEADER)).toBe("1");
    expect(
      response.headers.get(
        `${MIDDLEWARE_REQUEST_HEADER_PREFIX}${REQUESTED_PATH_HEADER}`,
      ),
    ).toBe("/huespedes?pagina=2");
    expectSecurityHeaders(response.headers);
  });
});
