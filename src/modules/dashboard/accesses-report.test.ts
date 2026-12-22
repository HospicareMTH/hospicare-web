// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  type Permission,
  PERMISSION_GROUPS,
  type UserAccess,
} from "@/modules/access";
import { countActionsSince, countAuditEntriesSince } from "@/modules/audit";

import { getAccessesReportFor } from "./service";

vi.mock("@/modules/audit", () => ({
  countAuditEntriesSince: vi.fn(async () => 12),
  countActionsSince: vi.fn(async () => 3),
}));
vi.mock("@/modules/access", async (importOriginal) => {
  const access = await importOriginal<typeof import("@/modules/access")>();
  return {
    ...access,
    countActiveUsers: vi.fn(async () => ({
      activeCount: 8,
      withTwoFactorCount: 2,
      withPasskeyCount: 3,
    })),
    countRoles: vi.fn(async () => 4),
    countPendingInvitations: vi.fn(async () => 1),
  };
});

function createAccess(permissions: readonly Permission[]): UserAccess {
  return {
    userId: "usuario-ficticio",
    roleId: null,
    isSuperUser: false,
    permissions: new Set(permissions),
  };
}

// 7.2, RN-01: la ventana empieza a las 00:00 de Buenos Aires del sexto día anterior.
const WINDOW_START = new Date("2026-11-11T00:00:00-03:00");

describe("inicio: reporte Accesos", () => {
  beforeEach(() => {
    vi.mocked(countAuditEntriesSince).mockClear();
  });

  it("RF-DAS-01, CA-20: sin su permiso no consulta ni devuelve el reporte", async () => {
    const accessWithoutReport = createAccess(
      PERMISSION_GROUPS.flatMap((group) =>
        group.permissions.map((permission) => permission.key),
      ).filter((permission) => permission !== "dashboard.accesses.view"),
    );

    await expect(getAccessesReportFor(accessWithoutReport)).resolves.toBeNull();
    expect(countAuditEntriesSince).not.toHaveBeenCalled();
  });

  it("RF-DAS-02, 7.2: cuenta usuarios, segundo factor, huella o rostro, roles, invitaciones, la actividad y las exportaciones a Excel de 7 días, y dice si puede abrir el registro", async () => {
    const now = new Date("2026-11-17T12:00:00-03:00");

    await expect(
      getAccessesReportFor(
        createAccess(["dashboard.accesses.view", "admin.logs.view"]),
        now,
      ),
    ).resolves.toEqual({
      windowDays: 7,
      activeUserCount: 8,
      withTwoFactorCount: 2,
      withPasskeyCount: 3,
      roleCount: 4,
      pendingInvitationCount: 1,
      activityInWindowCount: 12,
      spreadsheetExportsInWindowCount: 3,
      canViewActivityLog: true,
    });
    expect(countAuditEntriesSince).toHaveBeenCalledWith(WINDOW_START);
    expect(countActionsSince).toHaveBeenCalledWith(
      [
        "guest.list_exported",
        "admission_interview.list_exported",
        "epicrisis.list_exported",
        "audit_log.list_exported",
      ],
      WINDOW_START,
    );
    await expect(
      getAccessesReportFor(createAccess(["dashboard.accesses.view"]), now),
    ).resolves.toMatchObject({ canViewActivityLog: false });
  });
});
