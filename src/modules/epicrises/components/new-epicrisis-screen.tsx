import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { LoadingStatus } from "@/components/shared/loading-status";
import { EPICRISES_DESTINATION } from "@/components/shared/navigation";
import { SectionSheet } from "@/components/shared/section-sheet";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { requirePermission } from "@/modules/access";
import { listGuestsWithoutActiveEpicrisis } from "@/modules/guests";
import { readSearchParam, type SearchParams } from "@/platform/list-query";

import { buildEpicrisisPath, GUEST_PARAMETER } from "../schemas";
import { startEpicrisisIssuance } from "../service";
import { EpicrisisForm } from "./epicrisis-form";
import { GuestPicker } from "./guest-picker";

const SCREEN_TITLE = "Emitir epicrisis";

async function GuestSelection({ isUnavailable }: { isUnavailable: boolean }) {
  const guests = await listGuestsWithoutActiveEpicrisis();
  return (
    <SectionSheet destination={EPICRISES_DESTINATION} title={SCREEN_TITLE}>
      {isUnavailable && (
        <Alert>
          <HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
          <AlertDescription className="text-base">
            No encontramos ese huésped, o está anulado. Elegí otro.
          </AlertDescription>
        </Alert>
      )}
      {guests.length === 0 ? (
        <p className="text-base text-muted-foreground">
          Todos los huéspedes vigentes ya tienen una epicrisis activa.
        </p>
      ) : (
        <GuestPicker guests={guests} />
      )}
    </SectionSheet>
  );
}

async function NewEpicrisisContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { access } = await requirePermission("epicrises.records.create");
  const guestId = readSearchParam(await searchParams, GUEST_PARAMETER);
  if (!guestId) {
    return <GuestSelection isUnavailable={false} />;
  }
  const start = await startEpicrisisIssuance(access, guestId);
  if (start.status === "existing") {
    redirect(buildEpicrisisPath(start.epicrisisId));
  }
  if (start.status === "unavailable") {
    return <GuestSelection isUnavailable />;
  }
  return (
    <SectionSheet
      destination={EPICRISES_DESTINATION}
      title={`${SCREEN_TITLE}: ${start.form.guest.fullName}`}
    >
      <EpicrisisForm mode={{ kind: "issue", form: start.form }} />
    </SectionSheet>
  );
}

export function NewEpicrisisScreen({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense
      fallback={
        <SectionSheet destination={EPICRISES_DESTINATION} title={SCREEN_TITLE}>
          <LoadingStatus label="Cargando los datos para emitir…" />
        </SectionSheet>
      }
    >
      <NewEpicrisisContent searchParams={searchParams} />
    </Suspense>
  );
}
