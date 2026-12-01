// @vitest-environment node

import { beforeEach, describe, expect, it } from "vitest";

import { resetTestDatabase } from "@/platform/database/test-database";

import { getEpicrisesReport } from "./service";
import {
  createActorUserId,
  insertEpicrisis,
  insertFictitiousGuestId,
} from "./test-fixtures";

const NOW = new Date("2026-12-01T12:00:00Z");
const DAY_IN_MILLISECONDS = 86_400_000;
const ANNULMENT_REASON = "Se emitió para otra persona.";

function daysBefore(days: number): Date {
  return new Date(NOW.getTime() - days * DAY_IN_MILLISECONDS);
}

async function insertEpicrisisIssued(
  clinicalRecordNumber: number,
  issuedAt: Date,
  overrides: Parameters<typeof insertEpicrisis>[1] = {},
): Promise<string> {
  const guestId = await insertFictitiousGuestId(clinicalRecordNumber, {
    firstName: "Persona",
    lastName: `Ficticia ${clinicalRecordNumber}`,
    dni: String(11_222_330 + clinicalRecordNumber),
  });
  return insertEpicrisis(guestId, {
    createdAt: issuedAt,
    updatedAt: issuedAt,
    editableUntil: new Date(issuedAt.getTime() + DAY_IN_MILLISECONDS),
    ...overrides,
  });
}

describe("epicrisis: reporte del inicio", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-DAS-02, 7.2: cuenta activas con las firmes, emitidas en 7 días con las anuladas y anuladas en total", async () => {
    const actorUserId = await createActorUserId();
    const annulment = {
      annulledAt: daysBefore(1),
      annulledByUserId: actorUserId,
      annulmentReason: ANNULMENT_REASON,
    };
    await insertEpicrisisIssued(1, daysBefore(2));
    await insertEpicrisisIssued(2, daysBefore(30));
    await insertEpicrisisIssued(3, daysBefore(3), annulment);
    await insertEpicrisisIssued(4, daysBefore(40), annulment);

    await expect(getEpicrisesReport(NOW)).resolves.toEqual({
      windowDays: 7,
      activeCount: 2,
      issuedInWindowCount: 2,
      annulledCount: 2,
    });
  });

  it("RF-DAS-02: sin epicrisis, todos los indicadores dan 0", async () => {
    await expect(getEpicrisesReport(NOW)).resolves.toEqual({
      windowDays: 7,
      activeCount: 0,
      issuedInWindowCount: 0,
      annulledCount: 0,
    });
  });
});
