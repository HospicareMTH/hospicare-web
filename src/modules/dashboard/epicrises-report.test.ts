// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  type Permission,
  PERMISSION_GROUPS,
  type UserAccess,
} from "@/modules/access";
import { getEpicrisesReport } from "@/modules/epicrises";

import { getEpicrisesReportFor } from "./service";

vi.mock("@/modules/epicrises", () => ({
  EPICRISIS_LIST_EXPORTED_ACTION: "epicrisis.list_exported",
  getEpicrisesReport: vi.fn(async () => ({
    windowDays: 7,
    activeCount: 4,
    issuedInWindowCount: 2,
    annulledCount: 1,
  })),
}));

function createAccess(permissions: readonly Permission[]): UserAccess {
  return {
    userId: "usuario-ficticio",
    roleId: null,
    isSuperUser: false,
    permissions: new Set(permissions),
  };
}

describe("inicio: reporte Epicrisis", () => {
  beforeEach(() => {
    vi.mocked(getEpicrisesReport).mockClear();
  });

  it("RF-DAS-01, CA-20: sin su permiso no consulta ni devuelve el reporte", async () => {
    const accessWithoutReport = createAccess(
      PERMISSION_GROUPS.flatMap((group) =>
        group.permissions.map((permission) => permission.key),
      ).filter((permission) => permission !== "dashboard.epicrises.view"),
    );

    await expect(
      getEpicrisesReportFor(accessWithoutReport),
    ).resolves.toBeNull();
    expect(getEpicrisesReport).not.toHaveBeenCalled();
  });

  it("RF-DAS-02: con su permiso devuelve los indicadores y si puede abrir el listado", async () => {
    await expect(
      getEpicrisesReportFor(
        createAccess(["dashboard.epicrises.view", "epicrises.records.view"]),
      ),
    ).resolves.toEqual({
      windowDays: 7,
      activeCount: 4,
      issuedInWindowCount: 2,
      annulledCount: 1,
      canViewEpicrises: true,
    });
    await expect(
      getEpicrisesReportFor(createAccess(["dashboard.epicrises.view"])),
    ).resolves.toMatchObject({ canViewEpicrises: false });
  });
});
