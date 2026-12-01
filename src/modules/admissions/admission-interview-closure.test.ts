// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  closeGuestWithEpicrisis,
  insertAnnulledEpicrisis,
} from "@/testing/epicrisis-closure";

import {
  ADMISSION_INTERVIEW_REJECTION_MESSAGES,
  annulAdmissionInterview,
  createAdmissionInterview,
  findAdmissionInterview,
  updateAdmissionInterview,
} from "./service";
import {
  buildValidInput,
  createActorUserId,
  parseDetails,
} from "./test-fixtures";

const VALID_REASON = "Carga duplicada por error";
const CLOSED_RECORD_CODE = "HC005";

async function createInterview(actorUserId: string): Promise<string> {
  const result = await createAdmissionInterview(
    actorUserId,
    parseDetails(await buildValidInput()),
  );
  if (result.status !== "success") {
    throw new Error("No se creó la entrevista de prueba.");
  }
  return result.interviewId;
}

async function loadView(interviewId: string) {
  const view = await findAdmissionInterview(interviewId);
  if (!view) {
    throw new Error("No se encontró la entrevista de prueba.");
  }
  return view;
}

// Admisiones no usa guests: el huésped de la entrevista se inserta directo.
async function insertGuestOfInterview(
  interviewId: string,
  clinicalRecordNumber: number,
): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin, admission_interview_id
        ) values (
          ${clinicalRecordNumber}, '2026-11-12', 'Persona', 'Ficticia',
          '1950-01-01', '11222333', 'Calle Ficticia 123', 'admission',
          ${interviewId}
        )
        returning id`,
  );
  const [guest] = result.rows;
  if (!guest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  return guest.id;
}

async function listAuditActions(interviewId: string): Promise<string[]> {
  const result = await getDatabase().execute<{ action: string }>(
    sql`select action from audit_log where resource_id = ${interviewId} order by id`,
  );
  return result.rows.map(({ action }) => action);
}

const CLOSED = {
  status: "rejected",
  message: ADMISSION_INTERVIEW_REJECTION_MESSAGES.closedByEpicrisis,
};

describe("admisiones: entrevista de un huésped con epicrisis activa", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("CA-14, RN-05, RF-ENT-04: no se edita y no deja rastro en el registro de actividad", async () => {
    const actorUserId = await createActorUserId();
    const interviewId = await createInterview(actorUserId);
    await closeGuestWithEpicrisis(await insertGuestOfInterview(interviewId, 1));
    const view = await loadView(interviewId);
    const auditActionsBefore = await listAuditActions(interviewId);

    await expect(
      updateAdmissionInterview(
        actorUserId,
        interviewId,
        view.version,
        parseDetails({ ...view.details, guestAddress: "Calle Nueva 1" }),
      ),
    ).resolves.toEqual(CLOSED);

    await expect(loadView(interviewId)).resolves.toMatchObject({
      version: view.version,
      details: { guestAddress: "Calle Ficticia 123" },
    });
    await expect(listAuditActions(interviewId)).resolves.toEqual(
      auditActionsBefore,
    );
  });

  it("CA-14, RN-05, RF-ENT-05: no se anula", async () => {
    const actorUserId = await createActorUserId();
    const interviewId = await createInterview(actorUserId);
    await closeGuestWithEpicrisis(await insertGuestOfInterview(interviewId, 1));

    await expect(
      annulAdmissionInterview(actorUserId, interviewId, VALID_REASON),
    ).resolves.toEqual(CLOSED);
    await expect(loadView(interviewId)).resolves.toMatchObject({
      isAnnulled: false,
    });
  });

  it("RN-05: la base rechaza el cambio aunque no pase por el sistema", async () => {
    const actorUserId = await createActorUserId();
    const interviewId = await createInterview(actorUserId);
    await closeGuestWithEpicrisis(await insertGuestOfInterview(interviewId, 1));

    await expect(
      getDatabase().execute(
        sql`update admission_interviews set guest_address = 'Calle Nueva 1'
            where id = ${interviewId}`,
      ),
    ).rejects.toMatchObject({ cause: { code: CLOSED_RECORD_CODE } });
  });

  it("RN-06: sin epicrisis activa, o con la epicrisis anulada, la entrevista aceptada se sigue editando", async () => {
    const actorUserId = await createActorUserId();
    const acceptedInterviewId = await createInterview(actorUserId);
    await insertGuestOfInterview(acceptedInterviewId, 1);
    const reopenedInterviewId = await createInterview(actorUserId);
    await insertAnnulledEpicrisis(
      await insertGuestOfInterview(reopenedInterviewId, 2),
      actorUserId,
    );

    for (const interviewId of [acceptedInterviewId, reopenedInterviewId]) {
      const view = await loadView(interviewId);
      await expect(
        updateAdmissionInterview(
          actorUserId,
          interviewId,
          view.version,
          parseDetails({ ...view.details, guestAddress: "Calle Nueva 1" }),
        ),
      ).resolves.toEqual({ status: "success" });
    }
  });
});
