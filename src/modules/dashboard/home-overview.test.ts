// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  type CurrentUser,
  type Permission,
  PERMISSION_GROUPS,
} from "@/modules/access";
import {
  countRecentAdmissionInterviewsByDay,
  listPendingDecisionInterviews,
} from "@/modules/admissions";
import { countRecentDailyEvolutionsByDay } from "@/modules/daily-evolutions";
import { listAcceptedInterviewIds, listGuestsInCare } from "@/modules/guests";
import { countRecentMedicalOrdersByDay } from "@/modules/medical-orders";

import { findHomeViewPreference } from "./repository";
import { getHomeOverviewFor } from "./service";

const NOW = new Date("2026-11-24T15:00:00Z");
const WINDOW_DATES = [
  "2026-11-18",
  "2026-11-19",
  "2026-11-20",
  "2026-11-21",
  "2026-11-22",
  "2026-11-23",
  "2026-11-24",
];

function spreadCounts(counts: number[]) {
  return WINDOW_DATES.map((date, position) => ({
    date,
    count: counts[position] ?? 0,
  }));
}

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
  countRecentAdmissionInterviewsByDay: vi.fn(async () =>
    spreadCounts([0, 1, 0, 0, 2, 0, 1]),
  ),
}));

vi.mock("@/modules/daily-evolutions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/daily-evolutions")>()),
  countRecentDailyEvolutionsByDay: vi.fn(async () =>
    spreadCounts([3, 4, 2, 5, 3, 4, 1]),
  ),
}));

vi.mock("@/modules/medical-orders", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/medical-orders")>()),
  countRecentMedicalOrdersByDay: vi.fn(async () =>
    spreadCounts([1, 0, 0, 1, 0, 0, 0]),
  ),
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
  countRecentAdmissionInterviewsByDay,
  countRecentDailyEvolutionsByDay,
  countRecentMedicalOrdersByDay,
];

describe("inicio: bloques según permisos y vista", () => {
  beforeEach(() => {
    for (const source of DATA_SOURCES) {
      vi.mocked(source).mockClear();
    }
    vi.mocked(findHomeViewPreference).mockResolvedValue(null);
  });

  it("CA-20, RF-DAS-01: con todos los permisos muestra los tres bloques, la actividad en números y los accesos rápidos", async () => {
    const overview = await getHomeOverviewFor(createUser(ALL_PERMISSIONS), NOW);

    expect(overview).toEqual({
      availableBlocks: [
        "weekly_activity",
        "guests_in_care",
        "pending_interviews",
      ],
      preference: { hiddenBlocks: [], weeklyActivityView: "numbers" },
      weeklyActivity: {
        windowDates: WINDOW_DATES,
        series: [
          {
            kind: "dailyEvolutions",
            total: 22,
            dailyCounts: spreadCounts([3, 4, 2, 5, 3, 4, 1]),
          },
          {
            kind: "medicalOrders",
            total: 2,
            dailyCounts: spreadCounts([1, 0, 0, 1, 0, 0, 0]),
          },
          {
            kind: "admissionInterviews",
            total: 4,
            dailyCounts: spreadCounts([0, 1, 0, 0, 2, 0, 1]),
          },
        ],
      },
      guestsInCare: [GUEST_IN_CARE],
      pendingInterviews: [PENDING_INTERVIEW],
      canCreateInterview: true,
      canCreateGuest: true,
    });
    expect(listPendingDecisionInterviews).toHaveBeenCalledWith([
      "entrevista-aceptada",
    ]);
  });

  it("CA-20, RN-14: sin permisos no muestra bloques ni consulta datos", async () => {
    const overview = await getHomeOverviewFor(createUser([]), NOW);

    expect(overview).toMatchObject({
      availableBlocks: [],
      weeklyActivity: null,
      guestsInCare: null,
      pendingInterviews: null,
      canCreateInterview: false,
      canCreateGuest: false,
    });
    for (const source of DATA_SOURCES) {
      expect(source).not.toHaveBeenCalled();
    }
  });

  it("7.2: con solo el reporte de Admisiones, la actividad muestra únicamente las entrevistas", async () => {
    const overview = await getHomeOverviewFor(
      createUser(["dashboard.admissions.view"]),
      NOW,
    );

    expect(overview.availableBlocks).toEqual(["weekly_activity"]);
    expect(overview.weeklyActivity?.series.map(({ kind }) => kind)).toEqual([
      "admissionInterviews",
    ]);
    expect(countRecentDailyEvolutionsByDay).not.toHaveBeenCalled();
    expect(countRecentMedicalOrdersByDay).not.toHaveBeenCalled();
  });

  it("RF-DAS-03: no consulta los bloques que la persona ocultó y respeta su vista", async () => {
    vi.mocked(findHomeViewPreference).mockResolvedValue({
      hiddenBlocks: ["weekly_activity", "guests_in_care"],
      weeklyActivityView: "chart",
    });

    const overview = await getHomeOverviewFor(createUser(ALL_PERMISSIONS), NOW);

    expect(overview).toMatchObject({
      preference: {
        hiddenBlocks: ["weekly_activity", "guests_in_care"],
        weeklyActivityView: "chart",
      },
      weeklyActivity: null,
      guestsInCare: null,
      pendingInterviews: [PENDING_INTERVIEW],
    });
    expect(listGuestsInCare).not.toHaveBeenCalled();
    expect(countRecentDailyEvolutionsByDay).not.toHaveBeenCalled();
    expect(countRecentAdmissionInterviewsByDay).not.toHaveBeenCalled();
  });

  it("RF-DAS-04: los accesos rápidos dependen de sus permisos de carga", async () => {
    const overview = await getHomeOverviewFor(
      createUser(["admissions.interviews.create"]),
      NOW,
    );

    expect(overview).toMatchObject({
      canCreateInterview: true,
      canCreateGuest: false,
    });
  });
});
