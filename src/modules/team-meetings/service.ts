import { describeRecordAuthor } from "@/components/shared/record-author";
import { findUserNames } from "@/modules/access";
import { findLatestActionActors } from "@/modules/audit";
import { resolveProfessionalSignature } from "@/modules/catalogs";
import {
  guestIdSchema,
  listActiveGuestIds,
  lockGuestForClinicalChange,
} from "@/modules/guests";
import {
  computeEditableUntil,
  getTeamMeetingEditWindow,
  isWithinEditWindow,
} from "@/modules/settings";
import {
  type DatabaseTransaction,
  runInTransactionAs,
} from "@/platform/database/client";
import {
  formatDateTime,
  formatIsoDate,
  getReportWindowStart,
} from "@/platform/dates";
import {
  type OperationResult,
  type RejectedOperation,
  reject,
  SUCCESS,
} from "@/platform/operation-result";

import {
  annulTeamMeetingRecord,
  countActiveTeamMeetingsSince,
  type TeamMeetingRecord,
  findTeamMeetingGuestId,
  insertClarification,
  insertTeamMeeting,
  listActiveTeamMeetingRecords,
  listAllTeamMeetingRecordsOldestFirst,
  listClarificationRecords,
  lockTeamMeetingRecord,
  updateTeamMeetingRecord,
} from "./repository";
import { CLARIFICATION_LABEL, type TeamMeetingDetails } from "./schemas";

export const TEAM_MEETING_REJECTION_MESSAGES = {
  notAuthor: "Solo quien registró esta reunión puede corregirla o anularla.",
  outOfWindow:
    "Ya pasó el tiempo para corregir esta reunión. Podés agregarle una nota aclaratoria.",
  notAvailable:
    "Esta reunión ya no está en el historial. Actualizá la pantalla.",
  changedMeanwhile:
    "Otra persona cambió esta reunión mientras la editabas, así que tus cambios no se guardaron. Actualizá la pantalla para ver la versión actual.",
} as const;

function toVersion(updatedAt: Date): string {
  return updatedAt.toISOString();
}

export async function registerTeamMeeting(
  actorUserId: string,
  guestId: string,
  details: TeamMeetingDetails,
): Promise<OperationResult> {
  const [signature, editWindow] = await Promise.all([
    resolveProfessionalSignature(actorUserId),
    getTeamMeetingEditWindow(),
  ]);
  return runInTransactionAs(actorUserId, async (transaction) => {
    const guestRejection = await lockGuestForClinicalChange(
      transaction,
      guestId,
    );
    if (guestRejection) {
      return guestRejection;
    }
    const registeredAt = new Date();
    await insertTeamMeeting(transaction, {
      guestId,
      authorUserId: actorUserId,
      signature,
      meetingDate: details.meetingDate,
      text: details.text,
      registeredAt,
      editableUntil: computeEditableUntil(editWindow, registeredAt),
    });
    return SUCCESS;
  });
}

type LockedMeeting =
  { status: "locked"; meeting: TeamMeetingRecord } | RejectedOperation;

// Bloquea primero al huésped, como al registrar, y después la reunión.
async function lockActiveMeeting(
  transaction: DatabaseTransaction,
  meetingId: string,
): Promise<LockedMeeting> {
  const guestId = await findTeamMeetingGuestId(meetingId);
  if (!guestId) {
    return reject(TEAM_MEETING_REJECTION_MESSAGES.notAvailable);
  }
  const guestRejection = await lockGuestForClinicalChange(transaction, guestId);
  if (guestRejection) {
    return guestRejection;
  }
  const meeting = await lockTeamMeetingRecord(transaction, meetingId);
  if (!meeting || meeting.annulledAt) {
    return reject(TEAM_MEETING_REJECTION_MESSAGES.notAvailable);
  }
  return { status: "locked", meeting };
}

// RF-REU-04, RF-REU-06 y CA-25: solo su autor y dentro de la ventana.
function findAuthorChangeRejection(
  meeting: TeamMeetingRecord,
  actorUserId: string,
  now: Date,
): RejectedOperation | null {
  if (meeting.authorUserId !== actorUserId) {
    return reject(TEAM_MEETING_REJECTION_MESSAGES.notAuthor);
  }
  if (!isWithinEditWindow(meeting.editableUntil, now)) {
    return reject(TEAM_MEETING_REJECTION_MESSAGES.outOfWindow);
  }
  return null;
}

export function updateTeamMeeting(
  actorUserId: string,
  meetingId: string,
  expectedVersion: string,
  details: TeamMeetingDetails,
): Promise<OperationResult> {
  return runInTransactionAs(actorUserId, async (transaction) => {
    const locked = await lockActiveMeeting(transaction, meetingId);
    if (locked.status === "rejected") {
      return locked;
    }
    const now = new Date();
    const rejection = findAuthorChangeRejection(
      locked.meeting,
      actorUserId,
      now,
    );
    if (rejection) {
      return rejection;
    }
    if (toVersion(locked.meeting.updatedAt) !== expectedVersion) {
      return reject(TEAM_MEETING_REJECTION_MESSAGES.changedMeanwhile);
    }
    await updateTeamMeetingRecord(transaction, meetingId, details, now);
    return SUCCESS;
  });
}

export function annulTeamMeeting(
  actorUserId: string,
  meetingId: string,
  reason: string,
): Promise<OperationResult> {
  return runInTransactionAs(actorUserId, async (transaction) => {
    const locked = await lockActiveMeeting(transaction, meetingId);
    if (locked.status === "rejected") {
      return locked;
    }
    const now = new Date();
    const rejection = findAuthorChangeRejection(
      locked.meeting,
      actorUserId,
      now,
    );
    if (rejection) {
      return rejection;
    }
    await annulTeamMeetingRecord(transaction, meetingId, reason, now);
    return SUCCESS;
  });
}

// RF-REU-05: cualquiera con permiso de crear reuniones, también fuera de la ventana.
export async function addClarification(
  actorUserId: string,
  meetingId: string,
  text: string,
): Promise<OperationResult> {
  const signature = await resolveProfessionalSignature(actorUserId);
  return runInTransactionAs(actorUserId, async (transaction) => {
    const locked = await lockActiveMeeting(transaction, meetingId);
    if (locked.status === "rejected") {
      return locked;
    }
    await insertClarification(transaction, {
      teamMeetingId: meetingId,
      authorUserId: actorUserId,
      signature,
      text,
      createdAt: new Date(),
    });
    return SUCCESS;
  });
}

export type ClarificationView = {
  id: string;
  authorName: string | null;
  signature: string;
  text: string;
  createdAt: Date;
};

export type TeamMeetingView = {
  id: string;
  version: string;
  authorUserId: string | null;
  authorName: string | null;
  signature: string;
  meetingDate: string;
  text: string;
  registeredAt: Date;
  updatedAt: Date;
  editableUntil: Date;
  clarifications: ClarificationView[];
};

function nameOf(
  userNames: ReadonlyMap<string, string>,
  userId: string | null,
): string | null {
  return userId ? (userNames.get(userId) ?? null) : null;
}

export async function listTeamMeetings(
  candidateGuestId: string,
): Promise<TeamMeetingView[]> {
  const parsedGuestId = guestIdSchema.safeParse(candidateGuestId);
  if (!parsedGuestId.success) {
    return [];
  }
  const records = await listActiveTeamMeetingRecords(parsedGuestId.data);
  const clarifications = await listClarificationRecords(
    records.map(({ id }) => id),
  );
  const userNames = await findUserNames(
    [...records, ...clarifications].flatMap(({ authorUserId }) =>
      authorUserId ? [authorUserId] : [],
    ),
  );
  return records.map((record) => ({
    id: record.id,
    version: toVersion(record.updatedAt),
    authorUserId: record.authorUserId,
    authorName: nameOf(userNames, record.authorUserId),
    signature: record.signature,
    meetingDate: record.meetingDate,
    text: record.text,
    registeredAt: record.createdAt,
    updatedAt: record.updatedAt,
    editableUntil: record.editableUntil,
    clarifications: clarifications
      .filter(({ teamMeetingId }) => teamMeetingId === record.id)
      .map((clarification) => ({
        id: clarification.id,
        authorName: nameOf(userNames, clarification.authorUserId),
        signature: clarification.signature,
        text: clarification.text,
        createdAt: clarification.createdAt,
      })),
  }));
}

const TEAM_MEETING_ANNULLED_ACTION = "team_meeting.annulled";

export type ClarificationPrint = { heading: string; text: string };

export type TeamMeetingPrint = {
  heading: string;
  text: string;
  modifiedLine: string | null;
  annulmentLine: string | null;
  clarifications: ClarificationPrint[];
};

function describeByline(
  occurredAt: Date,
  authorName: string | null,
  signature: string,
): string {
  return `${formatDateTime(occurredAt)} · ${describeRecordAuthor(authorName)} · ${signature}`;
}

// R-12: quien anuló sale del registro de actividad; sin entrada se omite, nunca se inventa.
function describeAnnulment(
  record: TeamMeetingRecord,
  annulledByUserIds: ReadonlyMap<string, string | null>,
  userNames: ReadonlyMap<string, string>,
): string | null {
  if (!record.annulledAt || record.annulmentReason === null) {
    return null;
  }
  const annulledByUserId = annulledByUserIds.get(record.id);
  const responsible =
    annulledByUserId === undefined
      ? ""
      : ` por ${describeRecordAuthor(nameOf(userNames, annulledByUserId))}`;
  return `Anulada el ${formatDateTime(record.annulledAt)}${responsible}. Motivo: ${record.annulmentReason}`;
}

// RF-DOC-03 y R-12: todas, también las anuladas, de la fecha de reunión más antigua a la más reciente.
export async function listTeamMeetingPrints(
  guestId: string,
): Promise<TeamMeetingPrint[]> {
  const records = await listAllTeamMeetingRecordsOldestFirst(guestId);
  const annulledIds = records.flatMap(({ id, annulledAt }) =>
    annulledAt ? [id] : [],
  );
  const [clarifications, annulledByUserIds] = await Promise.all([
    listClarificationRecords(records.map(({ id }) => id)),
    findLatestActionActors(TEAM_MEETING_ANNULLED_ACTION, annulledIds),
  ]);
  const userNames = await findUserNames(
    [
      ...[...records, ...clarifications].map(
        ({ authorUserId }) => authorUserId,
      ),
      ...annulledByUserIds.values(),
    ].flatMap((userId) => (userId ? [userId] : [])),
  );
  return records.map((record) => ({
    heading: `Reunión del ${formatIsoDate(record.meetingDate)} · Registrada el ${describeByline(
      record.createdAt,
      nameOf(userNames, record.authorUserId),
      record.signature,
    )}`,
    text: record.text,
    modifiedLine:
      record.updatedAt.getTime() === record.createdAt.getTime()
        ? null
        : `Modificada el ${formatDateTime(record.updatedAt)}.`,
    annulmentLine: describeAnnulment(record, annulledByUserIds, userNames),
    clarifications: clarifications
      .filter(({ teamMeetingId }) => teamMeetingId === record.id)
      .map((clarification) => ({
        heading: `${CLARIFICATION_LABEL} · ${describeByline(
          clarification.createdAt,
          nameOf(userNames, clarification.authorUserId),
          clarification.signature,
        )}`,
        text: clarification.text,
      })),
  }));
}

export async function countRecentTeamMeetings(
  now: Date = new Date(),
): Promise<number> {
  return countActiveTeamMeetingsSince(
    getReportWindowStart(now),
    await listActiveGuestIds(),
  );
}
