// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";

import { updateTeamMeetingEditWindowAction } from "./actions";
import { getEditWindowSetting } from "./service";
import { TEAM_MEETING_EDIT_WINDOW_KEY } from "./tables";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const INITIAL_WINDOW = { mode: "duration", amount: 24, unit: "hours" };

describe("configuración: ventana de edición de reuniones de equipo", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-CFG-07: arranca en 24 horas", async () => {
    await expect(
      getEditWindowSetting(TEAM_MEETING_EDIT_WINDOW_KEY),
    ).resolves.toEqual({ window: INITIAL_WINDOW, lastModification: null });
  });

  it("RF-CFG-07, RN-20: guarda la ventana sin tocar las demás y lo anota en el registro de actividad", async () => {
    const actorUserId = await signInAsSuperUser();

    await expect(
      updateTeamMeetingEditWindowAction({
        mode: "duration",
        amount: "3",
        unit: "days",
      }),
    ).resolves.toEqual({ status: "success" });

    await expect(
      getEditWindowSetting(TEAM_MEETING_EDIT_WINDOW_KEY),
    ).resolves.toMatchObject({
      window: { mode: "duration", amount: 3, unit: "days" },
      lastModification: { modifiedByName: "Ana Prueba" },
    });
    await expect(
      getEditWindowSetting("medical_order_edit_window"),
    ).resolves.toMatchObject({ window: INITIAL_WINDOW });
    const auditEntries = await getDatabase().execute<{ actor_user_id: string }>(
      sql`select actor_user_id from audit_log
          where resource = 'system_setting'
            and resource_id = ${TEAM_MEETING_EDIT_WINDOW_KEY}`,
    );
    expect(auditEntries.rows).toEqual([{ actor_user_id: actorUserId }]);
  });

  it("RF-CFG-07: la base rechaza una ventana fuera de rango", async () => {
    await expect(
      getDatabase().execute(
        sql`update system_settings
            set value = '{"mode": "duration", "amount": 721, "unit": "hours"}'::jsonb
            where key = 'team_meeting_edit_window'`,
      ),
    ).rejects.toMatchObject({
      cause: { constraint: "system_settings_team_meeting_edit_window_format" },
    });
  });

  it("RN-14: sin permiso de modificar la configuración el servidor rechaza", async () => {
    await signInAsSuperUser();
    await restrictSignedInUserTo(["admin.system_settings.view"]);

    await expect(
      updateTeamMeetingEditWindowAction({
        mode: "immediate",
        amount: "",
        unit: "hours",
      }),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
  });
});
