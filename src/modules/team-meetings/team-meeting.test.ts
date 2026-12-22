// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GUEST_REJECTION_MESSAGES } from "@/modules/guests";
import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FICTITIOUS_SUPER_USER,
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";
import { closeGuestWithEpicrisis } from "@/testing/epicrisis-closure";

import { registerTeamMeetingAction } from "./actions";
import { teamMeetingSchema } from "./schemas";
import { listTeamMeetings } from "./service";
import { teamMeetings } from "./tables";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const MEETING_TEXT = "Se acordó reforzar el acompañamiento a la familia.";
const MEETING_DATE = "2026-11-10";
const HOUR_IN_MILLISECONDS = 3_600_000;
const SUPER_USER_ROLE_NAME = "Super user";

async function insertFictitiousGuestId(
  clinicalRecordNumber = 1,
): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into guests (
          clinical_record_number, hospitalization_date, first_name, last_name,
          birth_date, dni, address, origin
        ) values (
          ${clinicalRecordNumber}, '2026-11-12', 'Persona', 'Ficticia',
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

function insertProfessional(specialty: string | null) {
  return getDatabase().execute(
    sql`insert into healthcare_professionals (full_name, specialty, email, is_active)
        values ('Ana Prueba', ${specialty}, ${FICTITIOUS_SUPER_USER.email}, true)`,
  );
}

function setEditWindow(value: string) {
  return getDatabase().execute(
    sql`update system_settings set value = ${value}::jsonb
        where key = 'team_meeting_edit_window'`,
  );
}

async function findStoredMeeting(guestId: string) {
  const [meeting] = await getDatabase()
    .select()
    .from(teamMeetings)
    .where(sql`${teamMeetings.guestId} = ${guestId}`);
  if (!meeting) {
    throw new Error("No se encontró la reunión de prueba.");
  }
  return meeting;
}

describe("reunión de equipo: registrar y consultar", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-REU-02, RN-20: registra la reunión con su autor y lo anota en el registro de actividad", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();

    const result = await registerTeamMeetingAction(guestId, {
      meetingDate: MEETING_DATE,
      text: `  ${MEETING_TEXT}  `,
    });

    expect(result).toEqual({ status: "success" });
    await expect(listTeamMeetings(guestId)).resolves.toMatchObject([
      {
        meetingDate: MEETING_DATE,
        text: MEETING_TEXT,
        authorName: "Ana Prueba",
        signature: SUPER_USER_ROLE_NAME,
      },
    ]);
    const auditEntries = await getDatabase().execute<{
      action: string;
      actor_user_id: string;
    }>(
      sql`select action, actor_user_id from audit_log where resource = 'team_meeting'`,
    );
    expect(auditEntries.rows).toEqual([
      { action: "team_meeting.created", actor_user_id: actorUserId },
    ]);
  });

  it("RN-08: la firma guardada no cambia si después cambia la especialidad", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await insertProfessional("Medicina paliativa");
    await registerTeamMeetingAction(guestId, {
      meetingDate: MEETING_DATE,
      text: MEETING_TEXT,
    });

    await getDatabase().execute(
      sql`update healthcare_professionals set specialty = 'Clínica médica'`,
    );

    await expect(listTeamMeetings(guestId)).resolves.toMatchObject([
      { signature: "Medicina paliativa" },
    ]);
  });

  it("RF-REU-02, RF-CFG-03: fija el límite con la ventana vigente al registrar", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await setEditWindow('{"mode": "duration", "amount": 2, "unit": "hours"}');

    await registerTeamMeetingAction(guestId, {
      meetingDate: MEETING_DATE,
      text: MEETING_TEXT,
    });
    await setEditWindow('{"mode": "immediate"}');

    const meeting = await findStoredMeeting(guestId);
    expect(meeting.editableUntil.getTime() - meeting.createdAt.getTime()).toBe(
      2 * HOUR_IN_MILLISECONDS,
    );
  });

  it("RN-07: con bloqueo inmediato el límite es el mismo momento del registro", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await setEditWindow('{"mode": "immediate"}');

    await registerTeamMeetingAction(guestId, {
      meetingDate: MEETING_DATE,
      text: MEETING_TEXT,
    });

    const meeting = await findStoredMeeting(guestId);
    expect(meeting.editableUntil).toEqual(meeting.createdAt);
  });

  it("RF-REU-01, RF-REU-02: lista por fecha de reunión, de la más reciente a la más antigua, y admite varias por día", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    const otherGuestId = await insertFictitiousGuestId(2);
    await registerTeamMeetingAction(guestId, {
      meetingDate: "2026-11-20",
      text: "Reunión más reciente.",
    });
    await registerTeamMeetingAction(guestId, {
      meetingDate: "2026-11-10",
      text: "Primera reunión del día 10.",
    });
    await registerTeamMeetingAction(otherGuestId, {
      meetingDate: "2026-11-15",
      text: "Reunión de otro huésped.",
    });
    await registerTeamMeetingAction(guestId, {
      meetingDate: "2026-11-10",
      text: "Segunda reunión del día 10.",
    });

    const meetings = await listTeamMeetings(guestId);

    expect(
      meetings.map(({ meetingDate, text }) => [meetingDate, text]),
    ).toEqual([
      ["2026-11-20", "Reunión más reciente."],
      ["2026-11-10", "Segunda reunión del día 10."],
      ["2026-11-10", "Primera reunión del día 10."],
    ]);
  });

  it("RF-REU-02, RN-01: rechaza una fecha vacía, inválida o posterior a hoy en Buenos Aires, sin registrar", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-17T02:00:00Z"));
    const dateErrors = async (meetingDate: string) => {
      const result = teamMeetingSchema.safeParse({
        meetingDate,
        text: MEETING_TEXT,
      });
      return result.success
        ? []
        : result.error.issues.map(({ message }) => message);
    };

    expect(await dateErrors("")).toContain("Escribí la fecha de la reunión.");
    expect(await dateErrors("31/02/2026")).toContain(
      "La fecha de la reunión no es válida.",
    );
    expect(await dateErrors("2026-11-16")).toEqual([]);
    expect(await dateErrors("2026-11-17")).toEqual([
      "La fecha de la reunión no puede ser posterior a hoy.",
    ]);
    vi.useRealTimers();

    await expect(
      registerTeamMeetingAction(guestId, {
        meetingDate: "",
        text: MEETING_TEXT,
      }),
    ).resolves.toMatchObject({
      status: "invalid",
      fieldErrors: { meetingDate: ["Escribí la fecha de la reunión."] },
    });
    await expect(listTeamMeetings(guestId)).resolves.toEqual([]);
  });

  it("RF-REU-07: rechaza un texto corto junto al campo, sin registrar", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();

    const result = await registerTeamMeetingAction(guestId, {
      meetingDate: MEETING_DATE,
      text: "Corta",
    });

    expect(result).toEqual({
      status: "invalid",
      fieldErrors: {
        text: ["El resumen debe tener al menos 10 caracteres."],
      },
    });
    await expect(listTeamMeetings(guestId)).resolves.toEqual([]);
  });

  it("RF-HUE-06: con el huésped anulado no se registra", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await getDatabase().execute(
      sql`update guests set annulled_at = now(), annulled_by_user_id = ${actorUserId},
                 annulment_reason = 'Carga duplicada por error'
          where id = ${guestId}`,
    );

    await expect(
      registerTeamMeetingAction(guestId, {
        meetingDate: MEETING_DATE,
        text: MEETING_TEXT,
      }),
    ).resolves.toEqual({
      status: "rejected",
      message: GUEST_REJECTION_MESSAGES.annulled,
    });
  });

  it("CA-14, RN-05, RF-REU-02: con epicrisis activa no se registra", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await closeGuestWithEpicrisis(guestId);

    await expect(
      registerTeamMeetingAction(guestId, {
        meetingDate: MEETING_DATE,
        text: MEETING_TEXT,
      }),
    ).resolves.toEqual({
      status: "rejected",
      message: GUEST_REJECTION_MESSAGES.closedByEpicrisis,
    });
    await expect(listTeamMeetings(guestId)).resolves.toEqual([]);
  });

  it("RF-ROL-08, RN-14: sin permiso de crear reuniones el servidor rechaza", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await restrictSignedInUserTo([
      "guests.records.view",
      "guests.team_meetings.view",
    ]);

    await expect(
      registerTeamMeetingAction(guestId, {
        meetingDate: MEETING_DATE,
        text: MEETING_TEXT,
      }),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    await expect(listTeamMeetings(guestId)).resolves.toEqual([]);
  });
});
