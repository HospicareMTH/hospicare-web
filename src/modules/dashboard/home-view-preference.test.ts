// @vitest-environment node

import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";

import { saveHomeViewPreferenceAction } from "./actions";
import {
  DEFAULT_HOME_VIEW_PREFERENCE,
  getHomeViewPreference,
  requireAnyReportPermission,
} from "./service";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});

async function listAuditEntries() {
  const result = await getDatabase().execute<{
    action: string;
    targetUserId: string | null;
    newHiddenBlocks: string[] | null;
  }>(
    sql`select action, target_user_id as "targetUserId",
               array(select jsonb_array_elements_text(new_value -> 'hidden_blocks')) as "newHiddenBlocks"
        from audit_log where resource = 'home_view_preference' order by id`,
  );
  return result.rows;
}

describe("inicio: vista personalizada", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-DAS-03: sin elección guardada, muestra todos los bloques", async () => {
    const userId = await signInAsSuperUser();

    expect(await getHomeViewPreference(userId)).toEqual(
      DEFAULT_HOME_VIEW_PREFERENCE,
    );
    expect(DEFAULT_HOME_VIEW_PREFERENCE).toEqual({ hiddenBlocks: [] });
  });

  it("RF-DAS-03, RN-20: guarda la vista de cada persona y deja cada cambio en el registro de actividad", async () => {
    const userId = await signInAsSuperUser();

    await expect(
      saveHomeViewPreferenceAction({
        hiddenBlocks: ["pending_interviews"],
      }),
    ).resolves.toEqual({ status: "success" });
    await expect(
      saveHomeViewPreferenceAction({
        hiddenBlocks: [],
      }),
    ).resolves.toEqual({ status: "success" });

    expect(await getHomeViewPreference(userId)).toEqual({
      hiddenBlocks: [],
    });
    expect(await listAuditEntries()).toEqual([
      {
        action: "home_view_preference.created",
        targetUserId: userId,
        newHiddenBlocks: ["pending_interviews"],
      },
      {
        action: "home_view_preference.updated",
        targetUserId: userId,
        newHiddenBlocks: [],
      },
    ]);
  });

  it("RF-DAS-03: rechaza bloques que no existen, sin guardar nada", async () => {
    const userId = await signInAsSuperUser();

    await expect(
      saveHomeViewPreferenceAction({
        hiddenBlocks: ["otro_bloque"],
      }),
    ).resolves.toMatchObject({ status: "invalid" });

    expect(await getHomeViewPreference(userId)).toEqual(
      DEFAULT_HOME_VIEW_PREFERENCE,
    );
    expect(await listAuditEntries()).toEqual([]);
  });

  it("RF-DAS-03: ignora un bloque retirado que alguien había ocultado y conserva el resto", async () => {
    const userId = await signInAsSuperUser();
    await getDatabase().execute(
      sql`insert into home_view_preferences (user_id, hidden_blocks)
          values (${userId}, array['weekly_activity', 'guests_in_care'])`,
    );

    expect(await getHomeViewPreference(userId)).toEqual({
      hiddenBlocks: ["guests_in_care"],
    });
  });

  it("sección 9: la base solo acepta bloques y vistas conocidos", async () => {
    const userId = await signInAsSuperUser();

    await expect(
      getDatabase().execute(
        sql`insert into home_view_preferences (user_id, hidden_blocks)
            values (${userId}, array['otro_bloque'])`,
      ),
    ).rejects.toMatchObject({
      cause: { constraint: "home_view_preferences_hidden_blocks_known" },
    });
    await expect(
      getDatabase().execute(
        sql`insert into home_view_preferences (user_id, weekly_activity_view)
            values (${userId}, 'torta')`,
      ),
    ).rejects.toMatchObject({
      cause: {
        constraint: "home_view_preferences_weekly_activity_view_known",
      },
    });
  });
});

describe("Reportes: acceso", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("RF-DAS-01, RN-14: sin ningún permiso de reporte, la pantalla Reportes no se abre", async () => {
    await signInAsSuperUser();
    await restrictSignedInUserTo(["guests.records.view"]);

    await expect(requireAnyReportPermission()).rejects.toMatchObject({
      digest: FORBIDDEN_DIGEST,
    });
  });

  it("RF-DAS-01: con el permiso de un solo reporte, la pantalla Reportes se abre", async () => {
    await signInAsSuperUser();
    await restrictSignedInUserTo(["dashboard.guests.view"]);

    await expect(requireAnyReportPermission()).resolves.toMatchObject({
      access: { isSuperUser: false },
    });
  });
});
