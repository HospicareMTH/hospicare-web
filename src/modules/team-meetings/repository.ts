import { and, asc, count, desc, eq, gte, inArray, isNull } from "drizzle-orm";

import {
  type DatabaseTransaction,
  getDatabase,
} from "@/platform/database/client";

import { teamMeetingClarifications, teamMeetings } from "./tables";

export type TeamMeetingRecord = typeof teamMeetings.$inferSelect;

export type ClarificationRecord = typeof teamMeetingClarifications.$inferSelect;

export async function insertTeamMeeting(
  transaction: DatabaseTransaction,
  values: {
    guestId: string;
    authorUserId: string;
    signature: string;
    meetingDate: string;
    text: string;
    registeredAt: Date;
    editableUntil: Date;
  },
): Promise<void> {
  await transaction.insert(teamMeetings).values({
    guestId: values.guestId,
    authorUserId: values.authorUserId,
    signature: values.signature,
    meetingDate: values.meetingDate,
    text: values.text,
    createdAt: values.registeredAt,
    updatedAt: values.registeredAt,
    editableUntil: values.editableUntil,
  });
}

export function listActiveTeamMeetingRecords(
  guestId: string,
): Promise<TeamMeetingRecord[]> {
  return getDatabase()
    .select()
    .from(teamMeetings)
    .where(
      and(eq(teamMeetings.guestId, guestId), isNull(teamMeetings.annulledAt)),
    )
    .orderBy(
      desc(teamMeetings.meetingDate),
      desc(teamMeetings.createdAt),
      desc(teamMeetings.id),
    );
}

export function listAllTeamMeetingRecordsOldestFirst(
  guestId: string,
): Promise<TeamMeetingRecord[]> {
  return getDatabase()
    .select()
    .from(teamMeetings)
    .where(eq(teamMeetings.guestId, guestId))
    .orderBy(
      asc(teamMeetings.meetingDate),
      asc(teamMeetings.createdAt),
      asc(teamMeetings.id),
    );
}

export async function findTeamMeetingGuestId(
  meetingId: string,
): Promise<string | null> {
  const [meeting] = await getDatabase()
    .select({ guestId: teamMeetings.guestId })
    .from(teamMeetings)
    .where(eq(teamMeetings.id, meetingId));
  return meeting?.guestId ?? null;
}

export async function lockTeamMeetingRecord(
  transaction: DatabaseTransaction,
  meetingId: string,
): Promise<TeamMeetingRecord | null> {
  const [meeting] = await transaction
    .select()
    .from(teamMeetings)
    .where(eq(teamMeetings.id, meetingId))
    .for("update");
  return meeting ?? null;
}

export async function updateTeamMeetingRecord(
  transaction: DatabaseTransaction,
  meetingId: string,
  { meetingDate, text }: { meetingDate: string; text: string },
  updatedAt: Date,
): Promise<void> {
  await transaction
    .update(teamMeetings)
    .set({ meetingDate, text, updatedAt })
    .where(eq(teamMeetings.id, meetingId));
}

export async function annulTeamMeetingRecord(
  transaction: DatabaseTransaction,
  meetingId: string,
  reason: string,
  annulledAt: Date,
): Promise<void> {
  await transaction
    .update(teamMeetings)
    .set({ annulledAt, annulmentReason: reason })
    .where(eq(teamMeetings.id, meetingId));
}

export async function insertClarification(
  transaction: DatabaseTransaction,
  values: {
    teamMeetingId: string;
    authorUserId: string;
    signature: string;
    text: string;
    createdAt: Date;
  },
): Promise<void> {
  await transaction.insert(teamMeetingClarifications).values(values);
}

export function listClarificationRecords(
  meetingIds: readonly string[],
): Promise<ClarificationRecord[]> {
  if (meetingIds.length === 0) {
    return Promise.resolve([]);
  }
  return getDatabase()
    .select()
    .from(teamMeetingClarifications)
    .where(inArray(teamMeetingClarifications.teamMeetingId, [...meetingIds]))
    .orderBy(
      asc(teamMeetingClarifications.createdAt),
      asc(teamMeetingClarifications.id),
    );
}

export async function countActiveTeamMeetingsSince(
  windowStart: Date,
  guestIds: readonly string[],
): Promise<number> {
  const [counts] = await getDatabase()
    .select({ total: count() })
    .from(teamMeetings)
    .where(
      and(
        isNull(teamMeetings.annulledAt),
        gte(teamMeetings.createdAt, windowStart),
        inArray(teamMeetings.guestId, [...guestIds]),
      ),
    );
  return counts?.total ?? 0;
}
