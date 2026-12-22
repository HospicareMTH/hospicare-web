// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";

import { countPendingInvitations } from "./invitations/service";
import { countRoles } from "./roles/service";
import { countActiveUsers } from "./users/service";

const NOW = new Date("2026-11-17T12:00:00-03:00");
const YESTERDAY = new Date("2026-11-16T12:00:00-03:00");
const TOMORROW = new Date("2026-11-18T12:00:00-03:00");

async function insertUser(
  id: string,
  {
    hasTwoFactor = false,
    revokedAt = null,
    revokedUntil = null,
  }: {
    hasTwoFactor?: boolean;
    revokedAt?: Date | null;
    revokedUntil?: Date | null;
  } = {},
): Promise<void> {
  await getDatabase().execute(
    sql`insert into users (
          id, name, email, two_factor_enabled, access_revoked_at,
          access_revoked_until
        ) values (
          ${id}, 'Persona Ficticia', ${`${id}@hospicare.test`}, ${hasTwoFactor},
          ${revokedAt}, ${revokedUntil}
        )`,
  );
}

async function insertInvitation(
  tokenHash: string,
  status: "pending" | "accepted" | "revoked",
  expiresAt: Date,
): Promise<void> {
  await getDatabase().execute(
    sql`insert into invitations (email, name, role_id, token_hash, status, expires_at)
        select ${`${tokenHash}@hospicare.test`}, 'Persona Ficticia', id,
               ${tokenHash}, ${status}, ${expiresAt}
        from roles where system_key = 'user'`,
  );
}

describe("accesos: conteos del inicio", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("7.2: los usuarios activos no tienen una revocación vigente, y cuenta cuántos usan segundo factor y huella o rostro", async () => {
    await insertUser("activo-con-segundo-factor", { hasTwoFactor: true });
    await insertUser("activo-sin-segundo-factor");
    await insertUser("revocado", { hasTwoFactor: true, revokedAt: YESTERDAY });
    await insertUser("revocado-hasta-manana", {
      revokedAt: YESTERDAY,
      revokedUntil: TOMORROW,
    });
    await insertUser("revocacion-vencida", {
      revokedAt: YESTERDAY,
      revokedUntil: NOW,
    });

    for (const [id, userId] of [
      ["celular", "activo-sin-segundo-factor"],
      ["notebook", "activo-sin-segundo-factor"],
      ["celular-revocado", "revocado"],
    ]) {
      await getDatabase().execute(
        sql`insert into passkeys (
              id, name, public_key, user_id, credential_id, counter, device_type, backed_up
            ) values (${id}, 'Dispositivo ficticio', 'clave', ${userId}, ${id}, 0, 'singleDevice', false)`,
      );
    }

    await expect(countActiveUsers(NOW)).resolves.toEqual({
      activeCount: 3,
      withTwoFactorCount: 1,
      withPasskeyCount: 1,
    });
  });

  it("7.2: los roles incluyen los de sistema", async () => {
    await getDatabase().execute(
      sql`insert into roles (name) values ('Rol ficticio')`,
    );

    await expect(countRoles()).resolves.toBe(3);
  });

  it("7.2: las invitaciones pendientes no están aceptadas, revocadas ni vencidas", async () => {
    await insertInvitation("pendiente", "pending", TOMORROW);
    await insertInvitation("vencida", "pending", YESTERDAY);
    await insertInvitation("aceptada", "accepted", TOMORROW);
    await insertInvitation("revocada", "revoked", TOMORROW);

    await expect(countPendingInvitations(NOW)).resolves.toBe(1);
  });
});
