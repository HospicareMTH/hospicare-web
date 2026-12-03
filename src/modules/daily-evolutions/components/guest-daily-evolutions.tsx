import { describeRecordAuthor } from "@/components/shared/record-author";
import {
  getCurrentUser,
  hasPermission,
  type UserAccess,
} from "@/modules/access";
import { resolveProfessionalSignature } from "@/modules/catalogs";
import type { GuestTabSlot } from "@/modules/guests";
import { isWithinEditWindow } from "@/modules/settings";
import { formatDateTime } from "@/platform/dates";

import { type DailyEvolutionView, listDailyEvolutions } from "../service";
import { DailyEvolutionComposer } from "./daily-evolution-composer";
import {
  DailyEvolutionEntry,
  type DailyEvolutionEntryData,
} from "./daily-evolution-entry";

function canChangeGuestRecords(guest: GuestTabSlot): boolean {
  return !guest.isAnnulled && !guest.isClosed;
}

function toEntryData(
  evolution: DailyEvolutionView,
  access: UserAccess,
  guest: GuestTabSlot,
  clarificationSignature: string | null,
  now: Date,
): DailyEvolutionEntryData {
  const isWithinWindow = isWithinEditWindow(evolution.editableUntil, now);
  const isAuthor = evolution.authorUserId === access.userId;
  const canChange = canChangeGuestRecords(guest) && isAuthor && isWithinWindow;
  const wasModified =
    evolution.updatedAt.getTime() !== evolution.registeredAt.getTime();
  return {
    id: evolution.id,
    version: evolution.version,
    text: evolution.text,
    timeLabel: formatDateTime(evolution.registeredAt),
    timeIso: evolution.registeredAt.toISOString(),
    authorLabel: describeRecordAuthor(evolution.authorName),
    signature: evolution.signature,
    // RF-EVO-04: con epicrisis activa queda bloqueada aunque siga dentro de la ventana.
    isLocked: guest.isClosed || !isWithinWindow,
    editableUntilLabel: canChange
      ? formatDateTime(evolution.editableUntil)
      : null,
    modifiedAtLabel: wasModified ? formatDateTime(evolution.updatedAt) : null,
    clarifications: evolution.clarifications.map((clarification) => ({
      id: clarification.id,
      text: clarification.text,
      timeLabel: formatDateTime(clarification.createdAt),
      timeIso: clarification.createdAt.toISOString(),
      authorLabel: describeRecordAuthor(clarification.authorName),
      signature: clarification.signature,
    })),
    canEdit:
      canChange && hasPermission(access, "guests.daily_evolutions.update"),
    canAnnul:
      canChange && hasPermission(access, "guests.daily_evolutions.annul"),
    clarificationSignature,
  };
}

export async function GuestDailyEvolutions({ guest }: { guest: GuestTabSlot }) {
  const { access } = await getCurrentUser();
  if (!hasPermission(access, "guests.daily_evolutions.view")) {
    return null;
  }
  const canWrite =
    canChangeGuestRecords(guest) &&
    hasPermission(access, "guests.daily_evolutions.create");
  const [evolutions, signature] = await Promise.all([
    listDailyEvolutions(guest.id),
    canWrite ? resolveProfessionalSignature(access.userId) : null,
  ]);
  const now = new Date();

  return (
    <div className="flex flex-col gap-6">
      {signature !== null && (
        <div className="border-b pb-6">
          <DailyEvolutionComposer guestId={guest.id} signature={signature} />
        </div>
      )}
      {evolutions.length > 0 ? (
        <ol className="flex flex-col">
          {evolutions.map((evolution) => (
            <DailyEvolutionEntry
              key={`${evolution.id}-${evolution.version}-${evolution.clarifications.length}`}
              evolution={toEntryData(evolution, access, guest, signature, now)}
            />
          ))}
        </ol>
      ) : (
        <p className="text-base text-muted-foreground">
          Todavía no hay evoluciones registradas.
        </p>
      )}
    </div>
  );
}
