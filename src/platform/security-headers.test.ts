// @vitest-environment node

import { describe, expect, it } from "vitest";

import { buildSecurityHeaders } from "./security-headers";

const STORAGE_ORIGIN = "https://almacenamiento.ejemplo.test";

function readDirectives(headers: Record<string, string>): string[] {
  return headers["Content-Security-Policy"]
    .split(";")
    .map((directive) => directive.trim());
}

describe("buildSecurityHeaders", () => {
  it("SP-06: arma la CSP, frame-ancestors, X-Content-Type-Options, Referrer-Policy y Permissions-Policy", () => {
    const headers = buildSecurityHeaders({
      storageOrigin: STORAGE_ORIGIN,
      isDevelopment: false,
    });

    expect(readDirectives(headers)).toEqual([
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      `connect-src 'self' ${STORAGE_ORIGIN}`,
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "upgrade-insecure-requests",
    ]);
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Referrer-Policy"]).toBe("same-origin");
    expect(headers["Permissions-Policy"]).toBe(
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=(), browsing-topics=()",
    );
  });

  it("SP-06: sin almacenamiento configurado, solo permite conexiones al propio sitio", () => {
    const headers = buildSecurityHeaders({ isDevelopment: false });

    expect(readDirectives(headers)).toContain("connect-src 'self'");
  });

  it("SP-06: en desarrollo permite eval y no fuerza HTTPS", () => {
    const directives = readDirectives(
      buildSecurityHeaders({
        storageOrigin: STORAGE_ORIGIN,
        isDevelopment: true,
      }),
    );

    expect(directives).toContain(
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    );
    expect(directives).not.toContain("upgrade-insecure-requests");
  });
});
