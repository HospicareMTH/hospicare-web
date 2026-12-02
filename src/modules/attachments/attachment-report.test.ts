// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import { closeGuestWithEpicrisis } from "@/testing/epicrisis-closure";

import { getAttachmentsReport } from "./service";
import { attachments } from "./tables";
import {
  annulFictitiousGuest,
  annulFictitiousInterview,
  buildFictitiousAttachment,
  insertFictitiousGuestWithPhysicalEvaluation,
  insertFictitiousInterviewId,
} from "./test-fixtures";

const ONE_HOUR_IN_MILLISECONDS = 60 * 60 * 1000;

type Target = { admissionInterviewId?: string; physicalEvaluationId?: string };

async function insertAttachments(target: Target, count: number) {
  await getDatabase()
    .insert(attachments)
    .values(
      Array.from({ length: count }, () => buildFictitiousAttachment(target)),
    );
}

async function insertSecondGuestWithPhysicalEvaluation(): Promise<{
  guestId: string;
  evaluationId: string;
}> {
  const guest = await getDatabase().execute<{ id: string }>(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin
        ) values (
          2, '2026-11-12', 'Otra', 'Ficticia', '1950-01-01', '11222334',
          'Calle Ficticia 456', 'manual'
        )
        returning id`,
  );
  const guestId = guest.rows[0]?.id;
  if (!guestId) {
    throw new Error("No se creó el segundo huésped de prueba.");
  }
  const evaluation = await getDatabase().execute<{ id: string }>(
    sql`insert into physical_admission_evaluations (
          guest_id, evaluation_date, pain_score, tiredness_score, nausea_score,
          depression_score, anxiety_score, drowsiness_score, appetite_score,
          dyspnea_score, sleep_difficulty_score, wellbeing_score,
          has_pressure_ulcers, has_edemas, has_ostomies
        ) values (
          ${guestId}, '2026-11-12', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
          false, false, false
        )
        returning id`,
  );
  const evaluationId = evaluation.rows[0]?.id;
  if (!evaluationId) {
    throw new Error("No se creó la segunda evaluación física de prueba.");
  }
  return { guestId, evaluationId };
}

describe("adjuntos: reporte de Calidad de datos", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-DAS-02, 7.2: cuenta los adjuntos vigentes sin eliminados ni de entrevistas o huéspedes anulados", async () => {
    const activeInterviewId = await insertFictitiousInterviewId();
    const annulledInterviewId = await insertFictitiousInterviewId();
    await insertAttachments({ admissionInterviewId: activeInterviewId }, 2);
    await insertAttachments({ admissionInterviewId: annulledInterviewId }, 1);
    await annulFictitiousInterview(annulledInterviewId);
    await getDatabase()
      .insert(attachments)
      .values(
        buildFictitiousAttachment({
          admissionInterviewId: activeInterviewId,
          uploadedAt: new Date(Date.now() - ONE_HOUR_IN_MILLISECONDS),
          removedAt: new Date(),
        }),
      );

    const closedGuest = await insertFictitiousGuestWithPhysicalEvaluation();
    const annulledGuest = await insertSecondGuestWithPhysicalEvaluation();
    await insertAttachments(
      { physicalEvaluationId: closedGuest.evaluationId },
      3,
    );
    await insertAttachments(
      { physicalEvaluationId: annulledGuest.evaluationId },
      1,
    );
    await closeGuestWithEpicrisis(closedGuest.guestId);
    await annulFictitiousGuest(annulledGuest.guestId);

    await expect(getAttachmentsReport()).resolves.toEqual({
      interviewAttachmentCount: 2,
      physicalEvaluationAttachmentCount: 3,
    });
  });

  it("RF-DAS-02: sin adjuntos informa cero en cada origen", async () => {
    await expect(getAttachmentsReport()).resolves.toEqual({
      interviewAttachmentCount: 0,
      physicalEvaluationAttachmentCount: 0,
    });
  });
});
