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

import {
  updateMedicalOrderEditWindowAction,
  updateMedicalOrderTemplateAction,
} from "./actions";
import {
  getEditWindowSetting,
  getMedicalOrderTemplateSetting,
  MEDICAL_ORDER_TEMPLATE_REJECTION_MESSAGES,
} from "./service";
import { MEDICAL_ORDER_EDIT_WINDOW_KEY } from "./tables";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const FICTITIOUS_TEMPLATE = "GENERALES:\n1. Indicación ficticia de prueba.";

async function listSettingAuditEntries(key: string) {
  const result = await getDatabase().execute<{
    previousValue: unknown;
    newValue: unknown;
  }>(
    sql`select previous_value -> 'value' as "previousValue",
               new_value -> 'value' as "newValue"
        from audit_log
        where resource = 'system_setting' and resource_id = ${key}
        order by id`,
  );
  return result.rows;
}

describe("configuración: indicaciones", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-CFG-05: la ventana de edición de indicaciones arranca en 24 horas", async () => {
    const setting = await getEditWindowSetting(MEDICAL_ORDER_EDIT_WINDOW_KEY);

    expect(setting).toEqual({
      window: { mode: "duration", amount: 24, unit: "hours" },
      lastModification: null,
    });
  });

  it("RF-CFG-05, RN-20: guarda la ventana de indicaciones sin tocar la de evoluciones", async () => {
    await signInAsSuperUser();

    await expect(
      updateMedicalOrderEditWindowAction({
        mode: "duration",
        amount: "3",
        unit: "days",
      }),
    ).resolves.toEqual({ status: "success" });

    const setting = await getEditWindowSetting(MEDICAL_ORDER_EDIT_WINDOW_KEY);
    expect(setting.window).toEqual({
      mode: "duration",
      amount: 3,
      unit: "days",
    });
    expect(setting.lastModification?.modifiedByName).toBe("Ana Prueba");
    await expect(
      getEditWindowSetting("daily_evolution_edit_window"),
    ).resolves.toMatchObject({
      window: { mode: "duration", amount: 24, unit: "hours" },
    });
  });

  it("RF-CFG-05: la base rechaza una ventana de indicaciones fuera de rango", async () => {
    await expect(
      getDatabase().execute(
        sql`update system_settings
            set value = '{"mode": "duration", "amount": 721, "unit": "hours"}'::jsonb
            where key = 'medical_order_edit_window'`,
      ),
    ).rejects.toMatchObject({
      cause: {
        constraint: "system_settings_medical_order_edit_window_format",
      },
    });
  });

  it("RF-CFG-06: la plantilla arranca con el bloque Generales de la planilla del hospice", async () => {
    const setting = await getMedicalOrderTemplateSetting();

    expect(setting.template.startsWith("GENERALES:\n1. Controlar")).toBe(true);
    expect(setting.template).toContain("VIA SUBCUTANEA: (Hipodermoclisis)");
    expect(setting.template.endsWith("8 mg/ml: 20 gotas")).toBe(true);
    expect(setting.template.length).toBe(3962);
    expect(setting.lastModification).toBeNull();
  });

  it("RF-CFG-06, RN-20: guarda la plantilla y deja el texto anterior y el nuevo en el registro de actividad", async () => {
    await signInAsSuperUser();
    const { template: initialTemplate, version } =
      await getMedicalOrderTemplateSetting();

    await expect(
      updateMedicalOrderTemplateAction(version, {
        template: FICTITIOUS_TEMPLATE,
      }),
    ).resolves.toEqual({ status: "success" });

    const setting = await getMedicalOrderTemplateSetting();
    expect(setting.template).toBe(FICTITIOUS_TEMPLATE);
    expect(setting.version).not.toBe(version);
    expect(setting.lastModification?.modifiedByName).toBe("Ana Prueba");
    await expect(
      listSettingAuditEntries("medical_order_template"),
    ).resolves.toEqual([
      { previousValue: initialTemplate, newValue: FICTITIOUS_TEMPLATE },
    ]);
  });

  it("RF-CFG-06: la plantilla puede quedar vacía", async () => {
    await signInAsSuperUser();
    const { version } = await getMedicalOrderTemplateSetting();

    await expect(
      updateMedicalOrderTemplateAction(version, { template: "" }),
    ).resolves.toEqual({ status: "success" });
    await expect(getMedicalOrderTemplateSetting()).resolves.toMatchObject({
      template: "",
    });
  });

  it("RF-CFG-06: rechaza más de 10.000 caracteres junto al campo, también en la base", async () => {
    await signInAsSuperUser();
    const { version } = await getMedicalOrderTemplateSetting();

    await expect(
      updateMedicalOrderTemplateAction(version, {
        template: "a".repeat(10_001),
      }),
    ).resolves.toEqual({
      status: "invalid",
      fieldErrors: {
        template: ["La plantilla puede tener hasta 10.000 caracteres."],
      },
    });
    await expect(
      getDatabase().execute(
        sql`update system_settings
            set value = to_jsonb(repeat('a', 10001))
            where key = 'medical_order_template'`,
      ),
    ).rejects.toMatchObject({
      cause: { constraint: "system_settings_medical_order_template_format" },
    });
  });

  it("RF-CFG-06: si otra persona la cambió mientras tanto, rechaza el guardado sin pisarla", async () => {
    await signInAsSuperUser();
    const { version } = await getMedicalOrderTemplateSetting();
    await updateMedicalOrderTemplateAction(version, {
      template: FICTITIOUS_TEMPLATE,
    });

    await expect(
      updateMedicalOrderTemplateAction(version, {
        template: "Otra versión ficticia.",
      }),
    ).resolves.toEqual({
      status: "rejected",
      message: MEDICAL_ORDER_TEMPLATE_REJECTION_MESSAGES.changedMeanwhile,
    });
    await expect(getMedicalOrderTemplateSetting()).resolves.toMatchObject({
      template: FICTITIOUS_TEMPLATE,
    });
  });

  it("RN-20: guardar la misma plantilla no registra un cambio", async () => {
    await signInAsSuperUser();
    const { template, version } = await getMedicalOrderTemplateSetting();

    await expect(
      updateMedicalOrderTemplateAction(version, { template }),
    ).resolves.toEqual({ status: "success" });
    await expect(
      listSettingAuditEntries("medical_order_template"),
    ).resolves.toEqual([]);
  });

  it("RF-ROL-08: sin permiso de modificar la configuración el servidor rechaza la ventana y la plantilla", async () => {
    await signInAsSuperUser();
    const { version } = await getMedicalOrderTemplateSetting();
    await restrictSignedInUserTo(["admin.system_settings.view"]);

    await expect(
      updateMedicalOrderEditWindowAction({
        mode: "immediate",
        amount: "",
        unit: "hours",
      }),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    await expect(
      updateMedicalOrderTemplateAction(version, {
        template: FICTITIOUS_TEMPLATE,
      }),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    await expect(getMedicalOrderTemplateSetting()).resolves.toMatchObject({
      version,
    });
  });
});
