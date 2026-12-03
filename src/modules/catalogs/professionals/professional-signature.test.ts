// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FICTITIOUS_SUPER_USER,
  signInAsSuperUser,
} from "@/testing/action-session";

import { resolveProfessionalSignature } from "./service";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});

const SUPER_USER_ROLE_NAME = "Super user";

function insertProfessional(specialty: string | null) {
  return getDatabase().execute(
    sql`insert into healthcare_professionals (full_name, specialty, email, is_active)
        values ('Ana Prueba', ${specialty}, ${FICTITIOUS_SUPER_USER.email}, true)`,
  );
}

describe("firma profesional", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-EVO-03, RF-IND-03: firma con la especialidad del profesional activo con el mismo correo", async () => {
    const actorUserId = await signInAsSuperUser();
    await insertProfessional("Enfermería");

    await expect(resolveProfessionalSignature(actorUserId)).resolves.toBe(
      "Enfermería",
    );
  });

  it("CA-09, RF-EVO-03, RF-IND-03: sin especialidad o con el profesional inactivo, firma con el nombre del rol", async () => {
    const actorUserId = await signInAsSuperUser();
    await insertProfessional(null);
    await expect(resolveProfessionalSignature(actorUserId)).resolves.toBe(
      SUPER_USER_ROLE_NAME,
    );

    await getDatabase().execute(
      sql`update healthcare_professionals set specialty = 'Psicología', is_active = false`,
    );
    await expect(resolveProfessionalSignature(actorUserId)).resolves.toBe(
      SUPER_USER_ROLE_NAME,
    );
  });
});
