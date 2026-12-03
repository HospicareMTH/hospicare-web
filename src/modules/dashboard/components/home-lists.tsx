import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";
import { formatIsoDate } from "@/platform/dates";

import type { HomeOverview } from "../service";
import { HomeBlock, HomeBlockEmptyText, HomeBlockLoading } from "./home-block";
import { HOME_BLOCK_LABELS } from "./home-labels";

type GuestInCare = NonNullable<HomeOverview["guestsInCare"]>[number];
type PendingInterview = NonNullable<HomeOverview["pendingInterviews"]>[number];

function describeDaysInCare(days: number): string {
  return days === 1 ? "1 día" : `${days} días`;
}

function HomeListRow({
  href,
  title,
  description,
}: {
  href: string;
  title: string;
  description: string;
}) {
  return (
    <li>
      <Item asChild variant="muted" size="sm" className="text-base">
        <Link href={href}>
          <ItemContent className="min-w-0">
            <ItemTitle className="text-base">{title}</ItemTitle>
            <ItemDescription className="text-sm">{description}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              className="size-4 text-muted-foreground"
              aria-hidden="true"
            />
          </ItemActions>
        </Link>
      </Item>
    </li>
  );
}

// 7.2: nombre, historia clínica, días de internación y fecha de ingreso.
export function GuestsInCareBlock({
  guests,
}: {
  guests: GuestInCare[] | null;
}) {
  return (
    <HomeBlock
      id="guests-in-care"
      title={HOME_BLOCK_LABELS.guests_in_care}
      seeAllHref="/huespedes"
    >
      {guests === null ? (
        <HomeBlockLoading />
      ) : guests.length === 0 ? (
        <HomeBlockEmptyText>No hay huéspedes internados.</HomeBlockEmptyText>
      ) : (
        <ul className="flex flex-col gap-2">
          {guests.map((guest) => (
            <HomeListRow
              key={guest.id}
              href={`/huespedes/${guest.id}`}
              title={guest.fullName}
              description={`Historia clínica N.° ${guest.clinicalRecordNumber} · ${describeDaysInCare(guest.daysInCare)} · Ingresó el ${formatIsoDate(guest.hospitalizationDate)}`}
            />
          ))}
        </ul>
      )}
    </HomeBlock>
  );
}

// 7.2: entrevistas sin anular que todavía no dieron lugar a un huésped, la más antigua primero.
export function PendingInterviewsBlock({
  interviews,
}: {
  interviews: PendingInterview[] | null;
}) {
  return (
    <HomeBlock
      id="pending-interviews"
      title={HOME_BLOCK_LABELS.pending_interviews}
      seeAllHref="/admisiones"
    >
      {interviews === null ? (
        <HomeBlockLoading />
      ) : interviews.length === 0 ? (
        <HomeBlockEmptyText>
          No hay entrevistas esperando una decisión.
        </HomeBlockEmptyText>
      ) : (
        <ul className="flex flex-col gap-2">
          {interviews.map((interview) => (
            <HomeListRow
              key={interview.id}
              href={`/admisiones/${interview.id}`}
              title={interview.guestFullName}
              description={`Entrevista del ${formatIsoDate(interview.interviewDate)}`}
            />
          ))}
        </ul>
      )}
    </HomeBlock>
  );
}
