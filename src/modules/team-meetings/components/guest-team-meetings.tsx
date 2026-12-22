import { describeRecordAuthor } from "@/components/shared/record-author";
import {
  getCurrentUser,
  hasPermission,
  type UserAccess,
} from "@/modules/access";
import { resolveProfessionalSignature } from "@/modules/catalogs";
import type { GuestTabSlot } from "@/modules/guests";
import { isWithinEditWindow } from "@/modules/settings";
import {
  formatDateTime,
  formatIsoDate,
  getBusinessDate,
} from "@/platform/dates";

import { type TeamMeetingView, listTeamMeetings } from "../service";
import { TeamMeetingComposer } from "./team-meeting-composer";
import {
  TeamMeetingEntry,
  type TeamMeetingEntryData,
} from "./team-meeting-entry";

function canChangeGuestRecords(guest: GuestTabSlot): boolean {
  return !guest.isAnnulled && !guest.isClosed;
}

function toEntryData(
  meeting: TeamMeetingView,
  access: UserAccess,
  guest: GuestTabSlot,
  clarificationSignature: string | null,
  now: Date,
): TeamMeetingEntryData {
  const isWithinWindow = isWithinEditWindow(meeting.editableUntil, now);
  const isAuthor = meeting.authorUserId === access.userId;
  const canChange = canChangeGuestRecords(guest) && isAuthor && isWithinWindow;
  const wasModified =
    meeting.updatedAt.getTime() !== meeting.registeredAt.getTime();
  return {
    id: meeting.id,
    version: meeting.version,
    meetingDate: meeting.meetingDate,
    meetingDateLabel: formatIsoDate(meeting.meetingDate),
    text: meeting.text,
    timeLabel: formatDateTime(meeting.registeredAt),
    timeIso: meeting.registeredAt.toISOString(),
    authorLabel: describeRecordAuthor(meeting.authorName),
    signature: meeting.signature,
    // RF-REU-04: con epicrisis activa queda bloqueada aunque siga dentro de la ventana.
    isLocked: guest.isClosed || !isWithinWindow,
    editableUntilLabel: canChange
      ? formatDateTime(meeting.editableUntil)
      : null,
    modifiedAtLabel: wasModified ? formatDateTime(meeting.updatedAt) : null,
    clarifications: meeting.clarifications.map((clarification) => ({
      id: clarification.id,
      text: clarification.text,
      timeLabel: formatDateTime(clarification.createdAt),
      timeIso: clarification.createdAt.toISOString(),
      authorLabel: describeRecordAuthor(clarification.authorName),
      signature: clarification.signature,
    })),
    canEdit: canChange && hasPermission(access, "guests.team_meetings.update"),
    canAnnul: canChange && hasPermission(access, "guests.team_meetings.annul"),
    clarificationSignature,
  };
}

export async function GuestTeamMeetings({ guest }: { guest: GuestTabSlot }) {
  const { access } = await getCurrentUser();
  if (!hasPermission(access, "guests.team_meetings.view")) {
    return null;
  }
  const canWrite =
    canChangeGuestRecords(guest) &&
    hasPermission(access, "guests.team_meetings.create");
  const [meetings, signature] = await Promise.all([
    listTeamMeetings(guest.id),
    canWrite ? resolveProfessionalSignature(access.userId) : null,
  ]);
  const now = new Date();
  const today = getBusinessDate(now);

  return (
    <div className="flex flex-col gap-6">
      {signature !== null && (
        <div className="border-b pb-6">
          <TeamMeetingComposer
            guestId={guest.id}
            signature={signature}
            today={today}
          />
        </div>
      )}
      {meetings.length > 0 ? (
        <ol className="flex flex-col">
          {meetings.map((meeting) => (
            <TeamMeetingEntry
              key={`${meeting.id}-${meeting.version}-${meeting.clarifications.length}`}
              meeting={toEntryData(meeting, access, guest, signature, now)}
              today={today}
            />
          ))}
        </ol>
      ) : (
        <p className="text-base text-muted-foreground">
          Todavía no hay reuniones de equipo registradas.
        </p>
      )}
    </div>
  );
}
