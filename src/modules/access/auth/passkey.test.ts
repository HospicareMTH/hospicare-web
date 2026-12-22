// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import type { MailMessage } from "@/platform/mail";

import { getAuth } from "./auth";
import {
  ACCESS_REVOKED_ERROR_CODE,
  EMAIL_NOT_VERIFIED_ERROR_CODE,
} from "./schemas";
import { listUserPasskeys } from "./service";
import {
  createUserWithRole,
  FICTITIOUS_PASSWORD,
  findRoleId,
} from "../test-fixtures";
import { VirtualAuthenticator } from "./virtual-authenticator";

const sentMails = vi.hoisted(() => ({ messages: [] as MailMessage[] }));

vi.mock("@/platform/mail", () => ({
  sendMail: async (message: MailMessage) => {
    sentMails.messages.push(message);
  },
}));

const PERSON_EMAIL = "marta.ficticia@hospicare.test";
const OTHER_EMAIL = "olga.ficticia@hospicare.test";
const NEW_PASSWORD = "otra-clave-de-prueba";
const ATTEMPTS_ALLOWED = 5;
const BASE_URL = process.env.BETTER_AUTH_URL ?? "";

function callAuth(path: string, cookie: string, body?: object) {
  return getAuth().handler(
    new Request(`${BASE_URL}/api/auth${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        "content-type": "application/json",
        origin: BASE_URL,
        "cf-connecting-ip": "203.0.113.70",
        cookie,
      },
      body: body ? JSON.stringify(body) : undefined,
    }),
  );
}

function readCookies(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .filter((pair) => !pair?.endsWith("="))
    .join("; ");
}

async function signInCookie(email = PERSON_EMAIL): Promise<string> {
  return readCookies(
    await callAuth("/sign-in/email", "", {
      email,
      password: FICTITIOUS_PASSWORD,
    }),
  );
}

async function requestChallenge(path: string, cookie: string) {
  const response = await callAuth(path, cookie);
  const { challenge } = (await response.json()) as { challenge: string };
  return { challenge, cookie: `${cookie}; ${readCookies(response)}` };
}

async function register(
  cookie: string,
  authenticator = new VirtualAuthenticator(BASE_URL),
  body: object = {},
) {
  const pending = await requestChallenge(
    "/passkey/generate-register-options",
    cookie,
  );
  const response = await callAuth(
    "/passkey/verify-registration",
    pending.cookie,
    {
      name: "Celular de prueba",
      password: FICTITIOUS_PASSWORD,
      ...body,
      response: authenticator.register(pending.challenge),
    },
  );
  return { response, authenticator };
}

async function signInWith(authenticator: VirtualAuthenticator) {
  const pending = await requestChallenge(
    "/passkey/generate-authenticate-options",
    "",
  );
  return callAuth("/passkey/verify-authentication", pending.cookie, {
    response: authenticator.authenticate(pending.challenge),
  });
}

type AuditEntry = {
  action: string;
  status: string;
  actor_user_id: string | null;
  target_user_id: string | null;
  previous_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
};

async function listAuditEntries(action: string): Promise<AuditEntry[]> {
  const result = await getDatabase().execute<AuditEntry>(
    sql`select action, status, actor_user_id, target_user_id, previous_value, new_value
        from audit_log where action = ${action}`,
  );
  return result.rows;
}

describe("ingreso con huella o rostro", () => {
  let userId: string;

  beforeEach(async () => {
    await resetTestDatabase();
    sentMails.messages = [];
    ({ userId } = await createUserWithRole(
      PERSON_EMAIL,
      await findRoleId("Usuario"),
    ));
    await getDatabase().execute(sql`update users set email_verified = true`);
  });

  it("RF-ACC-19, RN-20: registra varios dispositivos con nombre y deja constancia sin datos secretos", async () => {
    const cookie = await signInCookie();

    const first = await register(cookie);
    const second = await register(cookie, undefined, { name: "Notebook" });

    expect(first.response.status).toBe(200);
    expect(second.response.status).toBe(200);
    expect(
      (await listUserPasskeys(userId)).map((device) => device.name),
    ).toEqual(["Celular de prueba", "Notebook"]);
    const entries = await listAuditEntries("passkey.created");
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      actor_user_id: userId,
      target_user_id: userId,
      new_value: { name: "Celular de prueba" },
    });
    expect(entries[0]?.new_value).not.toHaveProperty("public_key");
    expect(entries[0]?.new_value).not.toHaveProperty("credential_id");
  });

  it("RF-ACC-19: sin la contraseña correcta no registra el dispositivo", async () => {
    const cookie = await signInCookie();

    const wrong = await register(cookie, undefined, {
      password: "clave-incorrecta",
    });
    const missing = await register(cookie, undefined, { password: undefined });
    const early = await callAuth("/passkey/confirm-password", cookie, {
      password: "clave-incorrecta",
    });

    expect(await wrong.response.json()).toMatchObject({
      code: "INVALID_PASSWORD",
    });
    expect(missing.response.status).toBe(400);
    expect(early.ok).toBe(false);
    expect(await listUserPasskeys(userId)).toEqual([]);
  });

  it("RF-ACC-19: exige un nombre", async () => {
    const { response } = await register(await signInCookie(), undefined, {
      name: "  ",
    });

    expect(response.status).toBe(400);
  });

  it("RF-ACC-10: exige correo verificado y sesión", async () => {
    await getDatabase().execute(sql`update users set email_verified = false`);
    const cookie = await signInCookie();

    const unverified = await callAuth(
      "/passkey/generate-register-options",
      cookie,
    );
    const withoutSession = await callAuth(
      "/passkey/generate-register-options",
      "",
    );

    expect(await unverified.json()).toMatchObject({
      code: EMAIL_NOT_VERIFIED_ERROR_CODE,
    });
    expect(withoutSession.status).toBe(401);
  });

  it("RF-ACC-19: pide haber iniciado sesión en las últimas 24 horas", async () => {
    const cookie = await signInCookie();
    await getDatabase().execute(
      sql`update sessions set created_at = now() - interval '25 hours'`,
    );

    const response = await callAuth("/passkey/confirm-password", cookie, {
      password: FICTITIOUS_PASSWORD,
    });

    expect(await response.json()).toMatchObject({ code: "SESSION_NOT_FRESH" });
  });

  it("RF-ACC-20: rechaza un dispositivo que no verificó a la persona", async () => {
    const { response } = await register(
      await signInCookie(),
      new VirtualAuthenticator(BASE_URL, false),
    );

    expect(response.ok).toBe(false);
    expect(await listUserPasskeys(userId)).toEqual([]);
  });

  it("RF-ACC-20, RF-ACC-12: entra sin contraseña ni segundo factor", async () => {
    const { authenticator } = await register(await signInCookie());
    await getDatabase().execute(
      sql`update users set two_factor_enabled = true`,
    );

    const response = await signInWith(authenticator);

    expect(response.status).toBe(200);
    expect(readCookies(response)).toContain("session_token");
    const session = await callAuth("/get-session", readCookies(response));
    expect(await session.json()).toMatchObject({ user: { id: userId } });
  });

  it("RF-ACC-18: un acceso revocado no entra con su dispositivo", async () => {
    const { authenticator } = await register(await signInCookie());
    await getDatabase().execute(
      sql`update users set access_revoked_at = now()`,
    );

    const response = await signInWith(authenticator);

    expect(await response.json()).toMatchObject({
      code: ACCESS_REVOKED_ERROR_CODE,
    });
    expect(readCookies(response)).not.toContain("session_token");
  });

  it("RN-20: un dispositivo desconocido no entra y queda registrado como intento fallido", async () => {
    const response = await signInWith(new VirtualAuthenticator(BASE_URL));

    expect(response.status).toBe(401);
    const entries = await getDatabase().execute<{ status: string }>(
      sql`select status from audit_log where status = 'failure'`,
    );
    expect(entries.rows).toHaveLength(1);
  });

  it("4.1: bloquea el sexto ingreso con dispositivo en un minuto", async () => {
    const authenticator = new VirtualAuthenticator(BASE_URL);
    for (let attempt = 1; attempt <= ATTEMPTS_ALLOWED; attempt += 1) {
      expect((await signInWith(authenticator)).status).toBe(401);
    }

    expect((await signInWith(authenticator)).status).toBe(429);
  });

  it("RF-ACC-21, RN-20: quita un dispositivo solo con la contraseña y ya no sirve para entrar", async () => {
    const cookie = await signInCookie();
    const { authenticator } = await register(cookie);
    const [device] = await listUserPasskeys(userId);

    const wrong = await callAuth("/passkey/delete-passkey", cookie, {
      id: device?.id,
      password: "clave-incorrecta",
    });
    const removed = await callAuth("/passkey/delete-passkey", cookie, {
      id: device?.id,
      password: FICTITIOUS_PASSWORD,
    });

    expect(wrong.ok).toBe(false);
    expect(removed.status).toBe(200);
    expect(await listAuditEntries("passkey.deleted")).toEqual([
      expect.objectContaining({
        actor_user_id: userId,
        previous_value: expect.objectContaining({ name: "Celular de prueba" }),
      }),
    ]);
    expect((await signInWith(authenticator)).status).toBe(401);
  });

  it("RN-14: nadie quita el dispositivo de otra persona", async () => {
    await register(await signInCookie());
    const [device] = await listUserPasskeys(userId);
    await createUserWithRole(OTHER_EMAIL, await findRoleId("Usuario"));
    await getDatabase().execute(sql`update users set email_verified = true`);

    const response = await callAuth(
      "/passkey/delete-passkey",
      await signInCookie(OTHER_EMAIL),
      { id: device?.id, password: FICTITIOUS_PASSWORD },
    );

    expect(response.ok).toBe(false);
    expect(await listUserPasskeys(userId)).toHaveLength(1);
  });

  it("RF-ACC-21, RF-ACC-05: restablecer la contraseña quita todos los dispositivos", async () => {
    const cookie = await signInCookie();
    await register(cookie);
    await register(cookie, undefined, { name: "Notebook" });
    await callAuth("/request-password-reset", "", { email: PERSON_EMAIL });
    const message = sentMails.messages.at(-1);
    const resetUrl =
      message && "actionUrl" in message ? String(message.actionUrl) : "";
    const token = new URL(resetUrl).pathname.split("/").at(-1);

    const response = await callAuth("/reset-password", "", {
      token,
      newPassword: NEW_PASSWORD,
    });

    expect(response.status).toBe(200);
    expect(await listUserPasskeys(userId)).toEqual([]);
    expect(await listAuditEntries("passkey.deleted")).toHaveLength(2);
  });

  it("RF-ACC-16: cambiar la contraseña conserva los dispositivos", async () => {
    const cookie = await signInCookie();
    await register(cookie);

    const response = await callAuth("/change-password", cookie, {
      currentPassword: FICTITIOUS_PASSWORD,
      newPassword: NEW_PASSWORD,
      revokeOtherSessions: true,
    });

    expect(response.status).toBe(200);
    expect(await listUserPasskeys(userId)).toHaveLength(1);
  });
});
