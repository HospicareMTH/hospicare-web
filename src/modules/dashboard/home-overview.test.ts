// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  type CurrentUser,
  type Permission,
  PERMISSION_GROUPS,
} from "@/modules/access";
import { listPendingDecisionInterviews } from "@/modules/admissions";
import { listAcceptedInterviewIds, listGuestsInCare } from "@/modules/guests";

import { findHomeViewPreference } from "./repository";
import { getHomeOverviewFor } from "./service";

const NOW = new Date("2026-11-24T15:00:00Z");
const GUEST_IN_CARE = {
  id: "huesped-ficticio",
  fullName: "Persona Ficticia",
  clinicalRecordNumber: 12,
  hospitalizationDate: "2026-11-20",
  daysInCare: 5,
};

const PENDING_INTERVIEW = {
  id: "entrevista-ficticia",
  guestFullName: "Persona Entrevistada",
  interviewDate: "2026-11-22",
};

vi.mock("./repository", () => ({
  findHomeViewPreference: vi.fn(async () => null),
  upsertHomeViewPreference: vi.fn(),
}));

vi.mock("@/modules/guests", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/guests")>()),
  listGuestsInCare: vi.fn(async () => [GUEST_IN_CARE]),
  listAcceptedInterviewIds: vi.fn(async () => ["entrevista-aceptada"]),
}));

vi.mock("@/modules/admissions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/admissions")>()),
  listPendingDecisionInterviews: vi.fn(async () => [PENDING_INTERVIEW]),
}));

const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((group) =>
  group.permissions.map((permission) => permission.key),
);

function createUser(permissions: readonly Permission[]): CurrentUser {
  return {
    name: "Persona Ficticia",
    access: {
      userId: "usuario-ficticio",
      roleId: null,
      isSuperUser: false,
      permissions: new Set(permissions),
    },
  };
}

const DATA_SOURCES = [
  listGuestsInCare,
  listAcceptedInterviewIds,
  listPendingDecisionInterviews,
];

describe("inicio: bloques según permisos y vista", () => {
  beforeEach(() => {
    for (const source of DATA_SOURCES) {
      vi.mocked(source).mockClear();
    }
    vi.mocked(findHomeViewPreference).mockResolvedValue(null);
  });

  it("CA-20, RF-DAS-01: con todos los permisos muestra los dos bloques", async () => {
    const overview = await getHomeOverviewFor(createUser(ALL_PERMISSIONS), NOW);

    expect(overview).toEqual({
      availableBlocks: ["guests_in_care", "pending_interviews"],
      preference: { hiddenBlocks: [] },
      guestsInCare: [GUEST_IN_CARE],
      pendingInterviews: [PENDING_INTERVIEW],
    });
    expect(listPendingDecisionInterviews).toHaveBeenCalledWith([
      "entrevista-aceptada",
    ]);
  });

  it("CA-20, RN-14: sin permisos no muestra bloques ni consulta datos", async () => {
    const overview = await getHomeOverviewFor(createUser([]), NOW);

    expect(overview).toMatchObject({
      availableBlocks: [],
      guestsInCare: null,
      pendingInterviews: null,
    });
    for (const source of DATA_SOURCES) {
      expect(source).not.toHaveBeenCalled();
    }
  });

  it("RF-DAS-01: los permisos de los reportes ya no suman bloques al inicio", async () => {
    const overview = await getHomeOverviewFor(
      createUser(["dashboard.admissions.view"]),
      NOW,
    );

    expect(overview.availableBlocks).toEqual([]);
  });

  it("RF-DAS-03: no consulta los bloques que la persona ocultó", async () => {
    vi.mocked(findHomeViewPreference).mockResolvedValue({
      hiddenBlocks: ["guests_in_care"],
    });

    const overview = await getHomeOverviewFor(createUser(ALL_PERMISSIONS), NOW);

    expect(overview).toMatchObject({
      preference: {
        hiddenBlocks: ["guests_in_care"],
      },
      guestsInCare: null,
      pendingInterviews: [PENDING_INTERVIEW],
    });
    expect(listGuestsInCare).not.toHaveBeenCalled();
  });
});
