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

import { updateEpicrisisEditWindowAction } from "./actions";
import { describeEditWindow } from "./schemas";
import {
  getDailyEvolutionEditWindow,
  getEditWindowSetting,
  getEpicrisisEditWindow,
} from "./service";
import { EPICRISIS_EDIT_WINDOW_KEY } from "./tables";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const TWENTY_FOUR_HOURS = { mode: "duration", amount: 24, unit: "hours" };

type WindowAuditEntry = {
  action: string;
  previous_value: { value: unknown } | null;
  new_value: { value: unknown } | null;
};

async function listWindowAuditEntries(): Promise<WindowAuditEntry[]> {
  const result = await getDatabase().execute<WindowAuditEntry>(
    sql`select action, previous_value, new_value from audit_log
        where resource = 'system_setting' and resource_id = 'epicrisis_edit_window'
        order by id`,
  );
  return result.rows;
}

describe("configuración: ventana de edición de epicrisis", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-CFG-01: el valor inicial es 24 horas", async () => {
    const editWindow = await getEpicrisisEditWindow();

    expect(editWindow).toEqual(TWENTY_FOUR_HOURS);
    expect(describeEditWindow(editWindow)).toBe("24 horas");
  });

  it("RF-CFG-01, RN-20: guarda la ventana con quién la cambió y los valores anterior y nuevo", async () => {
    await signInAsSuperUser();

    const result = await updateEpicrisisEditWindowAction({
      mode: "duration",
      amount: "3",
      unit: "days",
    });

    expect(result).toEqual({ status: "success" });
    const setting = await getEditWindowSetting(EPICRISIS_EDIT_WINDOW_KEY);
    expect(setting.window).toEqual({
      mode: "duration",
      amount: 3,
      unit: "days",
    });
    expect(setting.lastModification?.modifiedByName).toBe("Ana Prueba");
    await expect(listWindowAuditEntries()).resolves.toMatchObject([
      {
        action: "system_setting.updated",
        previous_value: { value: TWENTY_FOUR_HOURS },
        new_value: { value: { mode: "duration", amount: 3, unit: "days" } },
      },
    ]);
  });

  it("RF-CFG-01: guardar la misma ventana no registra un cambio", async () => {
    await signInAsSuperUser();

    await updateEpicrisisEditWindowAction({
      mode: "duration",
      amount: "24",
      unit: "hours",
    });

    await expect(listWindowAuditEntries()).resolves.toEqual([]);
  });

  it("RF-CFG-01: cambiar la ventana de epicrisis no cambia la de evoluciones", async () => {
    await signInAsSuperUser();

    await updateEpicrisisEditWindowAction({
      mode: "immediate",
      amount: "",
      unit: "hours",
    });

    await expect(getEpicrisisEditWindow()).resolves.toEqual({
      mode: "immediate",
    });
    await expect(getDailyEvolutionEditWindow()).resolves.toEqual(
      TWENTY_FOUR_HOURS,
    );
  });

  it("RF-CFG-01: la acción rechaza más de 30 días junto al campo", async () => {
    await signInAsSuperUser();

    await expect(
      updateEpicrisisEditWindowAction({
        mode: "duration",
        amount: "31",
        unit: "days",
      }),
    ).resolves.toEqual({
      status: "invalid",
      fieldErrors: { amount: ["La ventana no puede superar los 30 días."] },
    });
    await expect(getEpicrisisEditWindow()).resolves.toEqual(TWENTY_FOUR_HOURS);
  });

  it("RF-ROL-08: sin permiso de modificar la configuración el servidor rechaza", async () => {
    await signInAsSuperUser();
    await restrictSignedInUserTo(["admin.system_settings.view"]);

    await expect(
      updateEpicrisisEditWindowAction({
        mode: "immediate",
        amount: "",
        unit: "hours",
      }),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    await expect(getEpicrisisEditWindow()).resolves.toEqual(TWENTY_FOUR_HOURS);
  });
});
