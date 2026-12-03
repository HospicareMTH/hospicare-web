// @vitest-environment node

import { beforeEach, describe, expect, it } from "vitest";

import { resetTestDatabase } from "@/platform/database/test-database";

import {
  countRecentAdmissionInterviewsByDay,
  getAdmissionsReport,
  listPendingDecisionInterviews,
} from "./service";
import { insertInterview } from "./test-fixtures";

type InterviewOverrides = Parameters<typeof insertInterview>[0];

async function insertInterviewId(
  overrides: InterviewOverrides,
): Promise<string> {
  const [interview] = await insertInterview(overrides);
  if (!interview) {
    throw new Error("No se creó la entrevista de prueba.");
  }
  return interview.id;
}

const NOW = new Date("2026-11-17T15:00:00Z");
const EIGHT_DAYS_AGO = new Date("2026-11-09T15:00:00Z");
const SIX_DAYS_AGO = new Date("2026-11-11T15:00:00Z");

describe("admisiones: reporte del inicio", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-DAS-02, 7.2: cuenta las cargadas en los últimos 7 días y las pendientes, sin anuladas", async () => {
    await insertInterview({ createdAt: SIX_DAYS_AGO });
    await insertInterview({ createdAt: EIGHT_DAYS_AGO });
    await insertInterview({
      createdAt: SIX_DAYS_AGO,
      annulledAt: SIX_DAYS_AGO,
      annulmentReason: "Motivo ficticio",
    });

    expect(await getAdmissionsReport([], NOW)).toEqual({
      windowDays: 7,
      createdInWindowCount: 1,
      activeCount: 2,
      acceptedCount: 0,
      pendingDecisionCount: 2,
      withHealthInsuranceCount: 0,
    });
  });

  it("7.2: las aceptadas cuentan para la conversión y dejan de estar pendientes", async () => {
    const acceptedId = await insertInterviewId({ createdAt: EIGHT_DAYS_AGO });
    await insertInterview({ createdAt: SIX_DAYS_AGO });
    await insertInterview({ createdAt: SIX_DAYS_AGO });

    expect(await getAdmissionsReport([acceptedId], NOW)).toEqual({
      windowDays: 7,
      createdInWindowCount: 2,
      activeCount: 3,
      acceptedCount: 1,
      pendingDecisionCount: 2,
      withHealthInsuranceCount: 0,
    });
  });

  it("7.2: una entrevista anulada con huésped vigente no cuenta para la conversión", async () => {
    const annulledId = await insertInterviewId({
      createdAt: SIX_DAYS_AGO,
      annulledAt: SIX_DAYS_AGO,
      annulmentReason: "Motivo ficticio",
    });
    await insertInterview({ createdAt: SIX_DAYS_AGO });

    expect(await getAdmissionsReport([annulledId], NOW)).toMatchObject({
      activeCount: 1,
      acceptedCount: 0,
      pendingDecisionCount: 1,
    });
  });

  it("RF-DAS-02: sin entrevistas, los indicadores quedan en cero", async () => {
    expect(await getAdmissionsReport([], NOW)).toEqual({
      windowDays: 7,
      createdInWindowCount: 0,
      activeCount: 0,
      acceptedCount: 0,
      pendingDecisionCount: 0,
      withHealthInsuranceCount: 0,
    });
  });

  it("7.2, RN-01: reparte las entrevistas por día calendario en hora de Buenos Aires, sin anuladas", async () => {
    await insertInterview({ createdAt: new Date("2026-11-17T02:30:00Z") });
    await insertInterview({ createdAt: new Date("2026-11-17T03:30:00Z") });
    await insertInterview({ createdAt: NOW });
    await insertInterview({
      createdAt: NOW,
      annulledAt: NOW,
      annulmentReason: "Motivo ficticio",
    });
    await insertInterview({ createdAt: EIGHT_DAYS_AGO });

    expect(await countRecentAdmissionInterviewsByDay(NOW)).toEqual([
      { date: "2026-11-11", count: 0 },
      { date: "2026-11-12", count: 0 },
      { date: "2026-11-13", count: 0 },
      { date: "2026-11-14", count: 0 },
      { date: "2026-11-15", count: 0 },
      { date: "2026-11-16", count: 1 },
      { date: "2026-11-17", count: 2 },
    ]);
  });

  it("7.2: las entrevistas a decidir son las no anuladas sin huésped, la más antigua primero", async () => {
    const acceptedId = await insertInterviewId({ interviewDate: "2026-11-01" });
    await insertInterview({
      interviewDate: "2026-11-02",
      annulledAt: SIX_DAYS_AGO,
      annulmentReason: "Motivo ficticio",
    });
    const newerId = await insertInterviewId({
      interviewDate: "2026-11-15",
      guestFirstName: "Beatriz",
      guestLastName: "Ficticia",
    });
    const olderId = await insertInterviewId({
      interviewDate: "2026-11-05",
      guestFirstName: "Alba",
      guestLastName: "Inventada",
    });

    expect(await listPendingDecisionInterviews([acceptedId])).toEqual([
      {
        id: olderId,
        guestFullName: "Alba Inventada",
        interviewDate: "2026-11-05",
      },
      {
        id: newerId,
        guestFullName: "Beatriz Ficticia",
        interviewDate: "2026-11-15",
      },
    ]);
  });
});
