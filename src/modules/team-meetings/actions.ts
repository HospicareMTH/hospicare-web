"use server";

import { z } from "zod";

import { requirePermission } from "@/modules/access";
import { GUEST_REJECTION_MESSAGES, guestIdSchema } from "@/modules/guests";
import {
  annulmentSchema,
  type AnnulmentInput,
} from "@/platform/field-validation";
import {
  type ActionResult,
  refreshOnSuccess,
  reject,
  toInvalidResult,
  toRejectedResult,
} from "@/platform/operation-result";

import {
  type ClarificationInput,
  clarificationSchema,
  teamMeetingIdSchema,
  type TeamMeetingInput,
  teamMeetingSchema,
} from "./schemas";
import {
  addClarification,
  annulTeamMeeting,
  TEAM_MEETING_REJECTION_MESSAGES,
  registerTeamMeeting,
  updateTeamMeeting,
} from "./service";

const versionSchema = z.iso.datetime({
  error: TEAM_MEETING_REJECTION_MESSAGES.notAvailable,
});

export async function registerTeamMeetingAction(
  guestId: string,
  input: TeamMeetingInput,
): Promise<ActionResult> {
  const { access } = await requirePermission("guests.team_meetings.create");
  const parsedGuestId = guestIdSchema.safeParse(guestId);
  if (!parsedGuestId.success) {
    return reject(GUEST_REJECTION_MESSAGES.notFound);
  }
  const parsedMeeting = teamMeetingSchema.safeParse(input);
  if (!parsedMeeting.success) {
    return toInvalidResult(parsedMeeting.error);
  }
  return refreshOnSuccess(
    await registerTeamMeeting(
      access.userId,
      parsedGuestId.data,
      parsedMeeting.data,
    ),
  );
}

export async function updateTeamMeetingAction(
  meetingId: string,
  version: string,
  input: TeamMeetingInput,
): Promise<ActionResult> {
  const { access } = await requirePermission("guests.team_meetings.update");
  const parsedMeetingId = teamMeetingIdSchema.safeParse(meetingId);
  if (!parsedMeetingId.success) {
    return reject(TEAM_MEETING_REJECTION_MESSAGES.notAvailable);
  }
  const parsedVersion = versionSchema.safeParse(version);
  if (!parsedVersion.success) {
    return toRejectedResult(parsedVersion.error);
  }
  const parsedMeeting = teamMeetingSchema.safeParse(input);
  if (!parsedMeeting.success) {
    return toInvalidResult(parsedMeeting.error);
  }
  return refreshOnSuccess(
    await updateTeamMeeting(
      access.userId,
      parsedMeetingId.data,
      parsedVersion.data,
      parsedMeeting.data,
    ),
  );
}

export async function annulTeamMeetingAction(
  meetingId: string,
  input: AnnulmentInput,
): Promise<ActionResult> {
  const { access } = await requirePermission("guests.team_meetings.annul");
  const parsedMeetingId = teamMeetingIdSchema.safeParse(meetingId);
  if (!parsedMeetingId.success) {
    return reject(TEAM_MEETING_REJECTION_MESSAGES.notAvailable);
  }
  const parsedAnnulment = annulmentSchema.safeParse(input);
  if (!parsedAnnulment.success) {
    return toInvalidResult(parsedAnnulment.error);
  }
  return refreshOnSuccess(
    await annulTeamMeeting(
      access.userId,
      parsedMeetingId.data,
      parsedAnnulment.data.reason,
    ),
  );
}

export async function addClarificationAction(
  meetingId: string,
  input: ClarificationInput,
): Promise<ActionResult> {
  const { access } = await requirePermission("guests.team_meetings.create");
  const parsedMeetingId = teamMeetingIdSchema.safeParse(meetingId);
  if (!parsedMeetingId.success) {
    return reject(TEAM_MEETING_REJECTION_MESSAGES.notAvailable);
  }
  const parsedClarification = clarificationSchema.safeParse(input);
  if (!parsedClarification.success) {
    return toInvalidResult(parsedClarification.error);
  }
  return refreshOnSuccess(
    await addClarification(
      access.userId,
      parsedMeetingId.data,
      parsedClarification.data.text,
    ),
  );
}
