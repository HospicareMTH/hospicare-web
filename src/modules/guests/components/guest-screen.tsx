import {
  AlertCircleIcon,
  PencilEdit02Icon,
  PrinterIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { LoadingStatus } from "@/components/shared/loading-status";
import { GUESTS_DESTINATION } from "@/components/shared/navigation";
import { SectionSheet } from "@/components/shared/section-sheet";
import { describeRecordAuthor } from "@/components/shared/record-author";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { hasPermission, requirePermission } from "@/modules/access";
import { buildAdmissionInterviewPath } from "@/modules/admissions";
import { formatDateTime, getBusinessDate } from "@/platform/dates";
import type { SearchParams } from "@/platform/list-query";

import {
  buildEditGuestPath,
  buildGuestFolderPath,
  DEFAULT_GUEST_TAB,
  GUEST_ORIGIN_LABELS,
  GUESTS_PATH,
  PRINT_FOLDER_LABEL,
  parseGuestTab,
} from "../schemas";
import {
  findGuestWithDetails,
  type GuestWithDetails,
  loadGuestCatalogFields,
} from "../service";
import { AnnulGuestButton } from "./annul-guest-button";
import { GuestForm } from "./guest-form";
import { type GuestTabPanel, GuestTabs } from "./guest-tabs";

const GUEST_TITLE = "Huésped";

export type GuestTabSlot = {
  id: string;
  fullName: string;
  isAnnulled: boolean;
  isClosed: boolean;
};

type GuestScreenProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
  renderDailyEvolutions: (guest: GuestTabSlot) => ReactNode;
  renderMedicalOrders: (guest: GuestTabSlot) => ReactNode;
  renderEvaluations: (guest: GuestTabSlot) => ReactNode;
  renderEpicrisis: (guest: GuestTabSlot) => ReactNode;
};
function RecordHistory({
  guest,
  interviewHref,
}: {
  guest: GuestWithDetails;
  interviewHref: string | null;
}) {
  const wasUpdated = guest.updatedAt.getTime() !== guest.createdAt.getTime();
  return (
    <p className="text-base text-muted-foreground">
      <span className="font-medium text-foreground tabular-nums">
        Historia clínica N.° {guest.clinicalRecordNumber}.
      </span>{" "}
      Origen: {GUEST_ORIGIN_LABELS[guest.origin]}.{" "}
      {interviewHref && (
        <>
          <Link
            href={interviewHref}
            className="font-medium text-primary underline underline-offset-4"
          >
            Ver la entrevista
          </Link>{" "}
        </>
      )}
      Cargado el {formatDateTime(guest.createdAt)} por{" "}
      {describeRecordAuthor(guest.createdByName)}.
      {wasUpdated &&
        ` Última modificación el ${formatDateTime(guest.updatedAt)} por ${describeRecordAuthor(guest.updatedByName)}.`}
    </p>
  );
}

async function GuestContent({
  params,
  searchParams,
  renderDailyEvolutions,
  renderMedicalOrders,
  renderEvaluations,
  renderEpicrisis,
}: GuestScreenProps) {
  const { access } = await requirePermission("guests.records.view");
  const { id } = await params;
  const requestedTab = parseGuestTab(await searchParams);
  const guest = await findGuestWithDetails(id);
  if (!guest) {
    notFound();
  }
  const interviewHref =
    guest.admissionInterviewId &&
    hasPermission(access, "admissions.interviews.view")
      ? buildAdmissionInterviewPath(guest.admissionInterviewId)
      : null;
  const canChange = !guest.annulment && !guest.isClosed;
  // RF-DOC-02: la carpeta se imprime también con el huésped anulado o con epicrisis activa.
  const canPrintFolder = hasPermission(access, "guests.folders.print");
  const canEdit = canChange && hasPermission(access, "guests.records.update");
  const canAnnul = canChange && hasPermission(access, "guests.records.annul");
  const tabSlot: GuestTabSlot = {
    id: guest.id,
    fullName: guest.fullName,
    isAnnulled: guest.annulment !== null,
    isClosed: guest.isClosed,
  };
  const catalogFields = await loadGuestCatalogFields(
    access,
    guest.savedSelections,
  );
  const panels: GuestTabPanel[] = [
    {
      value: "internacion",
      label: "Internación",
      content: (
        <GuestForm
          mode={{ kind: "view", version: guest.version }}
          initialGuest={guest.details}
          catalogFields={catalogFields}
          today={getBusinessDate(new Date())}
        />
      ),
    },
  ];
  if (hasPermission(access, "guests.daily_evolutions.view")) {
    panels.push({
      value: "evolucion-diaria",
      label: "Evolución diaria",
      content: renderDailyEvolutions(tabSlot),
    });
  }
  if (hasPermission(access, "guests.medical_orders.view")) {
    panels.push({
      value: "indicaciones",
      label: "Indicaciones",
      content: renderMedicalOrders(tabSlot),
    });
  }
  // RF-HUE-04: Evaluaciones aparece con el permiso de ver cualquiera de las dos.
  if (
    hasPermission(access, "guests.cam_evaluations.view") ||
    hasPermission(access, "guests.physical_evaluations.view")
  ) {
    panels.push({
      value: "evaluaciones",
      label: "Evaluaciones",
      content: renderEvaluations(tabSlot),
    });
  }
  const initialTab = panels.some(({ value }) => value === requestedTab)
    ? requestedTab
    : DEFAULT_GUEST_TAB;

  return (
    <SectionSheet destination={GUESTS_DESTINATION} title={guest.fullName}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <RecordHistory guest={guest} interviewHref={interviewHref} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button
            asChild
            variant="outline"
            className={DIALOG_BUTTON_CLASS_NAME}
          >
            <Link href={GUESTS_PATH}>Volver a Huéspedes</Link>
          </Button>
          {canPrintFolder && (
            <Button
              asChild
              variant="outline"
              className={DIALOG_BUTTON_CLASS_NAME}
            >
              <a
                href={buildGuestFolderPath(guest.id)}
                target="_blank"
                rel="noopener"
              >
                <HugeiconsIcon
                  icon={PrinterIcon}
                  data-icon="inline-start"
                  aria-hidden="true"
                />
                {PRINT_FOLDER_LABEL}
              </a>
            </Button>
          )}
          {canAnnul && (
            <AnnulGuestButton
              guest={{
                id: guest.id,
                fullName: guest.fullName,
                clinicalRecordNumber: guest.clinicalRecordNumber,
                origin: guest.origin,
              }}
            />
          )}
          {canEdit && (
            <Button asChild className={DIALOG_BUTTON_CLASS_NAME}>
              <Link href={buildEditGuestPath(guest.id)}>
                <HugeiconsIcon
                  icon={PencilEdit02Icon}
                  data-icon="inline-start"
                  aria-hidden="true"
                />
                Editar
              </Link>
            </Button>
          )}
        </div>
      </div>
      {guest.annulment && (
        <Alert>
          <HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
          <AlertDescription className="flex flex-col gap-1 text-base">
            <span>
              Anulado el {formatDateTime(guest.annulment.annulledAt)} por{" "}
              {describeRecordAuthor(guest.annulment.annulledByName)}. Se puede
              consultar, pero ya no se puede modificar.
            </span>
            <span className="whitespace-pre-line">
              Motivo: {guest.annulment.reason}
            </span>
          </AlertDescription>
        </Alert>
      )}
      {renderEpicrisis(tabSlot)}
      <GuestTabs initialTab={initialTab} panels={panels} />
    </SectionSheet>
  );
}

export function GuestScreen(props: GuestScreenProps) {
  return (
    <Suspense
      fallback={
        <SectionSheet destination={GUESTS_DESTINATION} title={GUEST_TITLE}>
          <LoadingStatus label="Cargando el huésped…" />
        </SectionSheet>
      }
    >
      <GuestContent {...props} />
    </Suspense>
  );
}
