// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FICTITIOUS_SUPER_USER,
  signInAsSuperUser,
} from "@/testing/action-session";

import {
  addClarification,
  annulTeamMeeting,
  listTeamMeetingPrints,
  listTeamMeetings,
  registerTeamMeeting,
} from "./service";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});

const MEETING_DATE = "2026-11-10";
const FIRST_TEXT = "Se presentó el caso a todo el equipo.";
const SECOND_TEXT = "Se acordó reforzar el acompañamiento.";
const CLARIFICATION_TEXT = "La familia ya fue avisada.";
const ANNULMENT_REASON = "Cargada en el huésped equivocado";
const DATE_TIME_PATTERN = String.raw`\d{2}/\d{2}/\d{4} \d{2}:\d{2}`;

async function insertFictitiousGuestId(): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin
        ) values (
          1, '2026-11-12', 'Persona', 'Ficticia',
          '1950-01-01', '11222333', 'Calle Ficticia 123', 'manual'
        )
        returning id`,
  );
  const [guest] = result.rows;
  if (!guest) {
    throw new Error("No se creó el huésped de prueba.");
  }
  return guest.id;
}

async function registerMeetingId(
  actorUserId: string,
  guestId: string,
  text: string,
  meetingDate = MEETING_DATE,
): Promise<string> {
  await registerTeamMeeting(actorUserId, guestId, { meetingDate, text });
  const meeting = (await listTeamMeetings(guestId)).find(
    (candidate) => candidate.text === text,
  );
  if (!meeting) {
    throw new Error("No se registró la reunión de prueba.");
  }
  return meeting.id;
}

function moveRegistrationOneHourBack(meetingId: string) {
  return getDatabase().execute(
    sql`update team_meetings
        set created_at = created_at - interval '1 hour',
            updated_at = updated_at - interval '1 hour'
        where id = ${meetingId}`,
  );
}

function annulWithoutKnownActor(meetingId: string) {
  return getDatabase().execute(
    sql`update team_meetings
        set annulled_at = now(), annulment_reason = ${ANNULMENT_REASON}
        where id = ${meetingId}`,
  );
}

describe("reunión de equipo en la carpeta", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-DOC-03, R-12: imprime por fecha de reunión, con las anuladas en su lugar, con quién la anuló, cuándo y el motivo, y las notas debajo", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const secondId = await registerMeetingId(
      actorUserId,
      guestId,
      SECOND_TEXT,
      "2026-11-20",
    );
    const firstId = await registerMeetingId(actorUserId, guestId, FIRST_TEXT);
    await addClarification(actorUserId, secondId, CLARIFICATION_TEXT);
    await annulTeamMeeting(actorUserId, firstId, ANNULMENT_REASON);

    const [first, second, ...rest] = await listTeamMeetingPrints(guestId);

    expect(rest).toEqual([]);
    expect(first?.text).toBe(FIRST_TEXT);
    expect(first?.heading).toMatch(
      new RegExp(
        `^Reunión del 10/11/2026 · Registrada el ${DATE_TIME_PATTERN} · ${FICTITIOUS_SUPER_USER.name} · .+$`,
      ),
    );
    expect(first?.annulmentLine).toMatch(
      new RegExp(
        `^Anulada el ${DATE_TIME_PATTERN} por ${FICTITIOUS_SUPER_USER.name}\\. Motivo: ${ANNULMENT_REASON}$`,
      ),
    );
    expect(first?.modifiedLine).toBeNull();
    expect(first?.clarifications).toEqual([]);
    expect(second?.text).toBe(SECOND_TEXT);
    expect(second?.annulmentLine).toBeNull();
    expect(second?.clarifications).toEqual([
      {
        heading: expect.stringMatching(
          new RegExp(
            `^Nota aclaratoria · ${DATE_TIME_PATTERN} · ${FICTITIOUS_SUPER_USER.name} · .+$`,
          ),
        ),
        text: CLARIFICATION_TEXT,
      },
    ]);
  });

  it("R-12: si quien anuló ya no tiene cuenta, lo dice", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const meetingId = await registerMeetingId(actorUserId, guestId, FIRST_TEXT);
    await annulWithoutKnownActor(meetingId);

    const [meeting] = await listTeamMeetingPrints(guestId);

    expect(meeting?.annulmentLine).toMatch(
      new RegExp(
        `^Anulada el ${DATE_TIME_PATTERN} por una persona que ya no tiene cuenta\\. Motivo: ${ANNULMENT_REASON}$`,
      ),
    );
  });

  it("R-12: si el registro de actividad no tiene la anulación, no inventa un responsable", async () => {
    const guestId = await insertFictitiousGuestId();
    await getDatabase().execute(
      sql`insert into team_meetings (
            guest_id, meeting_date, signature, text, created_at, editable_until, updated_at,
            annulled_at, annulment_reason
          ) values (
            ${guestId}, ${MEETING_DATE}, 'Medicina', ${FIRST_TEXT}, now(), now(), now(),
            now(), ${ANNULMENT_REASON}
          )`,
    );

    const [meeting] = await listTeamMeetingPrints(guestId);

    expect(meeting?.annulmentLine).toMatch(
      new RegExp(
        `^Anulada el ${DATE_TIME_PATTERN}\\. Motivo: ${ANNULMENT_REASON}$`,
      ),
    );
  });

  it("RF-DOC-03: una reunión corregida avisa cuándo se modificó", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const meetingId = await registerMeetingId(actorUserId, guestId, FIRST_TEXT);
    await moveRegistrationOneHourBack(meetingId);
    await getDatabase().execute(
      sql`update team_meetings set updated_at = now() where id = ${meetingId}`,
    );

    const [meeting] = await listTeamMeetingPrints(guestId);

    expect(meeting?.modifiedLine).toMatch(
      new RegExp(`^Modificada el ${DATE_TIME_PATTERN}\\.$`),
    );
  });
});
