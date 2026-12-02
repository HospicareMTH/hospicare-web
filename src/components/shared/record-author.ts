import { formatDateTime } from "@/platform/dates";

const FORMER_USER_LABEL = "una persona que ya no tiene cuenta";

export function describeRecordAuthor(name: string | null): string {
  return name ?? FORMER_USER_LABEL;
}

export function describeRecordEvent(
  occurredAt: Date,
  actorName: string | null,
): string {
  return `${formatDateTime(occurredAt)} por ${describeRecordAuthor(actorName)}`;
}
