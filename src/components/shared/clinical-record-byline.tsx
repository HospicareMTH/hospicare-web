import { SquareLock02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Badge } from "@/components/ui/badge";

// RN-08: cada registro clínico muestra cuándo se cargó, quién lo hizo y con qué firma.
export type ClinicalRecordByline = {
  timeLabel: string;
  timeIso: string;
  authorLabel: string;
  signature: string;
};

export type ClarificationEntry = ClinicalRecordByline & {
  id: string;
  text: string;
};

export function Byline({
  byline,
  prefix,
}: {
  byline: ClinicalRecordByline;
  prefix?: string;
}) {
  return (
    <>
      {prefix && (
        <span className="font-medium text-foreground">{prefix} · </span>
      )}
      <time
        dateTime={byline.timeIso}
        className="font-medium text-foreground tabular-nums"
      >
        {byline.timeLabel}
      </time>{" "}
      · {byline.authorLabel} · {byline.signature}
    </>
  );
}

export function LockedRecordBadge() {
  return (
    <Badge variant="outline">
      <HugeiconsIcon
        icon={SquareLock02Icon}
        data-icon="inline-start"
        aria-hidden="true"
      />
      Bloqueada
    </Badge>
  );
}

export function ClarificationList({
  clarifications,
  label,
}: {
  clarifications: readonly ClarificationEntry[];
  label: string;
}) {
  if (clarifications.length === 0) {
    return null;
  }
  return (
    <ol className="ml-1 flex flex-col gap-3 border-l pl-4">
      {clarifications.map((clarification) => (
        <li key={clarification.id} className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">
            <Byline byline={clarification} prefix={label} />
          </p>
          <p className="max-w-prose text-base whitespace-pre-line">
            {clarification.text}
          </p>
        </li>
      ))}
    </ol>
  );
}
