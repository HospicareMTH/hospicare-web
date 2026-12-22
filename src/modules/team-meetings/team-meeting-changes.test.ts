// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GUEST_REJECTION_MESSAGES } from "@/modules/guests";
import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";
import { closeGuestWithEpicrisis } from "@/testing/epicrisis-closure";

import {
  addClarificationAction,
  annulTeamMeetingAction,
  registerTeamMeetingAction,
  updateTeamMeetingAction,
} from "./actions";
import {
  addClarification,
  annulTeamMeeting,
  TEAM_MEETING_REJECTION_MESSAGES,
  listTeamMeetings,
  updateTeamMeeting,
} from "./service";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const MEETING_TEXT = "Se acordó reforzar el acompañamiento a la familia.";
const MEETING_DATE = "2026-11-10";
const CORRECTED_DATE = "2026-11-11";
const CORRECTED_TEXT =
  "Se acordó reforzar el acompañamiento a la familia durante la noche.";
const CLARIFICATION_TEXT = "La familia ya fue avisada.";
const ANNULMENT_REASON = "Cargada en el huésped equivocado";
const OTHER_USER_ID = "otra-persona-de-prueba";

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

async function insertOtherUserWithUserRole(): Promise<void> {
  await getDatabase().execute(
    sql`insert into users (id, name, email)
        values (${OTHER_USER_ID}, 'Bruno Prueba', 'bruno.prueba@hospicare.test')`,
  );
  await getDatabase().execute(
    sql`insert into user_roles (user_id, role_id)
        select ${OTHER_USER_ID}, id from roles where system_key = 'user'`,
  );
}

async function registerMeeting(guestId: string) {
  await registerTeamMeetingAction(guestId, {
    meetingDate: MEETING_DATE,
    text: MEETING_TEXT,
  });
  const [meeting] = await listTeamMeetings(guestId);
  if (!meeting) {
    throw new Error("No se registró la reunión de prueba.");
  }
  return meeting;
}

function moveWindowToThePast(meetingId: string) {
  return getDatabase().execute(
    sql`update team_meetings
        set created_at = now() - interval '2 days',
            updated_at = now() - interval '2 days',
            editable_until = now() - interval '1 day'
        where id = ${meetingId}`,
  );
}

async function listAuditEntries(resourceId: string) {
  const result = await getDatabase().execute<{
    action: string;
    operation: string;
    previous_text: string | null;
    new_text: string | null;
    previous_date: string | null;
    new_date: string | null;
  }>(
    sql`select action, operation,
               previous_value->>'text' as previous_text,
               new_value->>'text' as new_text,
               previous_value->>'meeting_date' as previous_date,
               new_value->>'meeting_date' as new_date
        from audit_log where resource_id = ${resourceId} order by id`,
  );
  return result.rows;
}

describe("reunión de equipo: editar, anular y notas aclaratorias", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-REU-04, RN-08, R-02: el autor corrige la fecha y el texto dentro de la ventana, la firma no cambia y queda el valor anterior", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const meeting = await registerMeeting(guestId);

    const result = await updateTeamMeetingAction(meeting.id, meeting.version, {
      meetingDate: CORRECTED_DATE,
      text: CORRECTED_TEXT,
    });

    expect(result).toEqual({ status: "success" });
    const [updated] = await listTeamMeetings(guestId);
    expect(updated).toMatchObject({
      meetingDate: CORRECTED_DATE,
      text: CORRECTED_TEXT,
      signature: meeting.signature,
    });
    expect(updated?.updatedAt.getTime()).toBeGreaterThan(
      meeting.registeredAt.getTime(),
    );
    const entries = await listAuditEntries(meeting.id);
    expect(entries.at(-1)).toEqual({
      action: "team_meeting.updated",
      operation: "update",
      previous_text: MEETING_TEXT,
      new_text: CORRECTED_TEXT,
      previous_date: MEETING_DATE,
      new_date: CORRECTED_DATE,
    });
  });

  it("R-03, RF-REU-04, RF-REU-06: nadie más que el autor la corrige ni la anula", async () => {
    await signInAsSuperUser();
    await insertOtherUserWithUserRole();
    const guestId = await insertFictitiousGuestId();
    const meeting = await registerMeeting(guestId);

    const rejectedUpdate = await updateTeamMeeting(
      OTHER_USER_ID,
      meeting.id,
      meeting.version,
      { meetingDate: MEETING_DATE, text: CORRECTED_TEXT },
    );
    const rejectedAnnulment = await annulTeamMeeting(
      OTHER_USER_ID,
      meeting.id,
      ANNULMENT_REASON,
    );

    const notAuthor = {
      status: "rejected",
      message: TEAM_MEETING_REJECTION_MESSAGES.notAuthor,
    };
    expect(rejectedUpdate).toEqual(notAuthor);
    expect(rejectedAnnulment).toEqual(notAuthor);
    await expect(listTeamMeetings(guestId)).resolves.toMatchObject([
      { meetingDate: MEETING_DATE, text: MEETING_TEXT },
    ]);
  });

  it("CA-25, RF-REU-05: fuera de la ventana rechaza editar y anular, y admite una nota aclaratoria", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const registered = await registerMeeting(guestId);
    await moveWindowToThePast(registered.id);
    const [meeting] = await listTeamMeetings(guestId);
    if (!meeting) {
      throw new Error("Falta la reunión de prueba.");
    }

    const outOfWindow = {
      status: "rejected",
      message: TEAM_MEETING_REJECTION_MESSAGES.outOfWindow,
    };
    await expect(
      updateTeamMeetingAction(meeting.id, meeting.version, {
        meetingDate: MEETING_DATE,
        text: CORRECTED_TEXT,
      }),
    ).resolves.toEqual(outOfWindow);
    await expect(
      annulTeamMeetingAction(meeting.id, { reason: ANNULMENT_REASON }),
    ).resolves.toEqual(outOfWindow);
    await expect(
      addClarificationAction(meeting.id, { text: CLARIFICATION_TEXT }),
    ).resolves.toEqual({ status: "success" });
    await expect(listTeamMeetings(guestId)).resolves.toMatchObject([
      {
        meetingDate: MEETING_DATE,
        text: MEETING_TEXT,
        clarifications: [{ text: CLARIFICATION_TEXT }],
      },
    ]);
  });

  it("RN-07: con bloqueo inmediato no se puede corregir después de registrarla", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await getDatabase().execute(
      sql`update system_settings set value = '{"mode": "immediate"}'::jsonb
          where key = 'team_meeting_edit_window'`,
    );
    const meeting = await registerMeeting(guestId);

    await expect(
      updateTeamMeetingAction(meeting.id, meeting.version, {
        meetingDate: MEETING_DATE,
        text: CORRECTED_TEXT,
      }),
    ).resolves.toEqual({
      status: "rejected",
      message: TEAM_MEETING_REJECTION_MESSAGES.outOfWindow,
    });
  });

  it("RF-REU-06, RN-04, RN-22: el autor la anula con motivo, sale del historial y queda como baja", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const meeting = await registerMeeting(guestId);

    const result = await annulTeamMeetingAction(meeting.id, {
      reason: ANNULMENT_REASON,
    });

    expect(result).toEqual({ status: "success" });
    await expect(listTeamMeetings(guestId)).resolves.toEqual([]);
    const entries = await listAuditEntries(meeting.id);
    expect(entries.at(-1)).toMatchObject({
      action: "team_meeting.annulled",
      operation: "delete",
    });
    const notAvailable = {
      status: "rejected",
      message: TEAM_MEETING_REJECTION_MESSAGES.notAvailable,
    };
    await expect(
      updateTeamMeetingAction(meeting.id, meeting.version, {
        meetingDate: MEETING_DATE,
        text: CORRECTED_TEXT,
      }),
    ).resolves.toEqual(notAvailable);
    await expect(
      addClarificationAction(meeting.id, { text: CLARIFICATION_TEXT }),
    ).resolves.toEqual(notAvailable);
  });

  it("R-20: la anulación exige un motivo de al menos 10 caracteres", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const meeting = await registerMeeting(guestId);

    await expect(
      annulTeamMeetingAction(meeting.id, { reason: "Error" }),
    ).resolves.toEqual({
      status: "invalid",
      fieldErrors: { reason: ["El motivo debe tener al menos 10 caracteres."] },
    });
    await expect(listTeamMeetings(guestId)).resolves.toHaveLength(1);
  });

  it("RF-REU-04: rechaza los cambios si la reunión cambió mientras tanto", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const meeting = await registerMeeting(guestId);
    await updateTeamMeetingAction(meeting.id, meeting.version, {
      meetingDate: MEETING_DATE,
      text: CORRECTED_TEXT,
    });

    await expect(
      updateTeamMeetingAction(meeting.id, meeting.version, {
        meetingDate: MEETING_DATE,
        text: MEETING_TEXT,
      }),
    ).resolves.toEqual({
      status: "rejected",
      message: TEAM_MEETING_REJECTION_MESSAGES.changedMeanwhile,
    });
  });

  it("RF-REU-05, RN-20: otra persona agrega notas firmadas con su criterio, en orden de carga", async () => {
    await signInAsSuperUser();
    await insertOtherUserWithUserRole();
    const guestId = await insertFictitiousGuestId();
    const meeting = await registerMeeting(guestId);

    await addClarification(OTHER_USER_ID, meeting.id, CLARIFICATION_TEXT);
    await addClarificationAction(meeting.id, {
      text: "Se avisó a la familia por teléfono.",
    });

    const [withClarifications] = await listTeamMeetings(guestId);
    expect(withClarifications?.clarifications).toMatchObject([
      {
        text: CLARIFICATION_TEXT,
        signature: "Usuario",
        authorName: "Bruno Prueba",
      },
      { text: "Se avisó a la familia por teléfono.", signature: "Super user" },
    ]);
    const auditEntries = await getDatabase().execute<{ total: number }>(
      sql`select count(*)::int as total from audit_log
          where action = 'team_meeting_clarification.created'`,
    );
    expect(auditEntries.rows[0]?.total).toBe(2);
  });

  it("RF-REU-05: la base no deja modificar una nota aclaratoria", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const meeting = await registerMeeting(guestId);
    await addClarificationAction(meeting.id, { text: CLARIFICATION_TEXT });

    await expect(
      getDatabase().execute(
        sql`update team_meeting_clarifications set text = 'Texto cambiado a mano'`,
      ),
    ).rejects.toMatchObject({ cause: { code: "42501" } });
  });

  it("RF-HUE-06: con el huésped anulado no se corrige ni se agregan notas", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const meeting = await registerMeeting(guestId);
    await getDatabase().execute(
      sql`update guests set annulled_at = now(), annulled_by_user_id = ${actorUserId},
                 annulment_reason = 'Carga duplicada por error'
          where id = ${guestId}`,
    );

    const annulled = {
      status: "rejected",
      message: GUEST_REJECTION_MESSAGES.annulled,
    };
    await expect(
      updateTeamMeetingAction(meeting.id, meeting.version, {
        meetingDate: MEETING_DATE,
        text: CORRECTED_TEXT,
      }),
    ).resolves.toEqual(annulled);
    await expect(
      addClarificationAction(meeting.id, { text: CLARIFICATION_TEXT }),
    ).resolves.toEqual(annulled);
  });

  it("CA-14, RN-05, RF-REU-05: con epicrisis activa no se corrige, no se anula ni se agregan notas, aun dentro de la ventana", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const meeting = await registerMeeting(guestId);
    await closeGuestWithEpicrisis(guestId);

    const closed = {
      status: "rejected",
      message: GUEST_REJECTION_MESSAGES.closedByEpicrisis,
    };
    await expect(
      updateTeamMeetingAction(meeting.id, meeting.version, {
        meetingDate: MEETING_DATE,
        text: CORRECTED_TEXT,
      }),
    ).resolves.toEqual(closed);
    await expect(
      annulTeamMeetingAction(meeting.id, { reason: ANNULMENT_REASON }),
    ).resolves.toEqual(closed);
    await expect(
      addClarificationAction(meeting.id, { text: CLARIFICATION_TEXT }),
    ).resolves.toEqual(closed);
    const [saved] = await listTeamMeetings(guestId);
    expect(saved).toMatchObject({
      meetingDate: MEETING_DATE,
      text: MEETING_TEXT,
      clarifications: [],
    });
  });

  it("RF-ROL-08, RN-14: sin permiso de modificar ni de anular el servidor rechaza", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const meeting = await registerMeeting(guestId);
    await restrictSignedInUserTo([
      "guests.records.view",
      "guests.team_meetings.view",
      "guests.team_meetings.create",
    ]);

    await expect(
      updateTeamMeetingAction(meeting.id, meeting.version, {
        meetingDate: MEETING_DATE,
        text: CORRECTED_TEXT,
      }),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    await expect(
      annulTeamMeetingAction(meeting.id, { reason: ANNULMENT_REASON }),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
  });
});
