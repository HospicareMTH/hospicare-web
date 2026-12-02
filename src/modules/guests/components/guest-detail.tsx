import Link from "next/link";
import type { ReactNode } from "react";

import { type DetailItem, DetailList } from "@/components/shared/detail-list";

import {
  buildGuestHospitalizationItems,
  buildGuestPersonalItems,
  GUEST_DETAIL_SECTION_LABELS,
} from "../guest-items";
import { GUEST_ORIGIN_LABELS } from "../schemas";
import type { GuestView } from "../service";

function DetailSection({
  id,
  title,
  items,
}: {
  id: string;
  title: string;
  items: DetailItem[];
}) {
  const titleId = `guest-detail-${id}-title`;
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-4">
      <h2 id={titleId} className="text-lg font-semibold">
        {title}
      </h2>
      <DetailList items={items} />
    </section>
  );
}

function describeOrigin(
  guest: GuestView,
  interviewHref: string | null,
): ReactNode {
  const originLabel = GUEST_ORIGIN_LABELS[guest.origin];
  if (!interviewHref) {
    return originLabel;
  }
  return (
    <>
      {originLabel}.{" "}
      <Link
        href={interviewHref}
        className="font-medium text-primary underline underline-offset-4"
      >
        Ver la entrevista
      </Link>
    </>
  );
}

export function GuestDetail({
  guest,
  interviewHref,
}: {
  guest: GuestView;
  interviewHref: string | null;
}) {
  return (
    <div className="flex flex-col gap-8">
      <DetailSection
        id="personal"
        title={GUEST_DETAIL_SECTION_LABELS.personal}
        items={buildGuestPersonalItems(guest)}
      />
      <DetailSection
        id="hospitalization"
        title={GUEST_DETAIL_SECTION_LABELS.hospitalization}
        items={buildGuestHospitalizationItems(
          guest,
          describeOrigin(guest, interviewHref),
        )}
      />
    </div>
  );
}
