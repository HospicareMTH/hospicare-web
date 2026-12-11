import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

import { buildSignInPath, REQUESTED_PATH_HEADER } from "@/modules/access";
import { findStorageOrigin } from "@/platform/object-storage";
import { buildSecurityHeaders } from "@/platform/security-headers";

const PUBLIC_PATH_PATTERN =
  /^\/(?:api|iniciar-sesion|registro|invitaciones\/aceptar|recuperar-contrasena|restablecer-contrasena|2fa)/;

function routeRequest(request: NextRequest): NextResponse {
  if (PUBLIC_PATH_PATTERN.test(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  const requestedPath = request.nextUrl.pathname + request.nextUrl.search;

  if (!getSessionCookie(request)) {
    return NextResponse.redirect(
      new URL(buildSignInPath(requestedPath), request.url),
    );
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(REQUESTED_PATH_HEADER, requestedPath);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export function proxy(request: NextRequest) {
  const response = routeRequest(request);
  const securityHeaders = buildSecurityHeaders({
    storageOrigin: findStorageOrigin(),
    isDevelopment: process.env.NODE_ENV === "development",
  });
  for (const [name, value] of Object.entries(securityHeaders)) {
    response.headers.set(name, value);
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|ico|webp|webmanifest|txt|xml)$).*)",
  ],
};
