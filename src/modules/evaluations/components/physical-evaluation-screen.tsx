import { AlertCircleIcon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { LoadingStatus } from "@/components/shared/loading-status";
import { GUESTS_DESTINATION } from "@/components/shared/navigation";
import { SectionSheet } from "@/components/shared/section-sheet";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { hasPermission, requirePermission } from "@/modules/access";
import {
  buildGuestEvaluationsPath,
  findGuestLockMessage,
  findGuestSummary,
  type GuestSummary,
} from "@/modules/guests";
import { getBusinessDate } from "@/platform/dates";

import {
  buildEditPhysicalEvaluationPath,
  buildEmptyPhysicalEvaluation,
  buildPhysicalEvaluationPath,
} from "../schemas";
import {
  findPhysicalEvaluationOfGuest,
  loadPhysicalEvaluationCatalogs,
} from "../service";
import { EvaluationHistory } from "./evaluation-history";
import { PhysicalEvaluationForm } from "./physical-evaluation-form";

const SCREEN_TITLE = "Evaluación física de ingreso";
const EDIT_SCREEN_TITLE = "Modificar evaluación física de ingreso";

function GuestIdentity({ guest }: { guest: GuestSummary }) {
  return (
    <p className="text-base text-muted-foreground">
      {guest.fullName} ·{" "}
      <span className="tabular-nums">
        Historia clínica N.° {guest.clinicalRecordNumber}
      </span>
    </p>
  );
}

function LinkButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <div>
      <Button asChild variant="outline" className={DIALOG_BUTTON_CLASS_NAME}>
        <Link href={href}>{children}</Link>
      </Button>
    </div>
  );
}

function LockNotice({ message }: { message: string }) {
  return (
    <Alert>
      <HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
      <AlertDescription className="text-base">{message}</AlertDescription>
    </Alert>
  );
}

export type PhysicalEvaluationAttachmentsSlot = {
  physicalEvaluationId: string | null;
  isEditing: boolean;
};

type RenderAttachments = (slot: PhysicalEvaluationAttachmentsSlot) => ReactNode;

type PhysicalEvaluationScreenProps = {
  params: Promise<{ id: string }>;
  renderAttachments: RenderAttachments;
};

// RF-FIS-01 y RF-FIS-02: sin evaluación se carga acá; con evaluación se consulta en su formulario, en solo lectura.
async function PhysicalEvaluationContent({
  params,
  renderAttachments,
}: PhysicalEvaluationScreenProps) {
  const { access } = await requirePermission(
    "guests.physical_evaluations.view",
  );
  const { id } = await params;
  const guest = await findGuestSummary(id);
  if (!guest) {
    notFound();
  }
  const evaluation = await findPhysicalEvaluationOfGuest(guest.id);
  const lockMessage = findGuestLockMessage(guest);
  const evaluationsHref = buildGuestEvaluationsPath(guest.id);
  const today = getBusinessDate(new Date());

  if (!evaluation) {
    const canCreate =
      lockMessage === null &&
      hasPermission(access, "guests.physical_evaluations.create");
    return (
      <SectionSheet destination={GUESTS_DESTINATION} title={SCREEN_TITLE}>
        <GuestIdentity guest={guest} />
        {lockMessage && <LockNotice message={lockMessage} />}
        {canCreate ? (
          <>
            <PhysicalEvaluationForm
              guestId={guest.id}
              mode={{ kind: "create" }}
              initialEvaluation={buildEmptyPhysicalEvaluation(today)}
              catalogs={await loadPhysicalEvaluationCatalogs(access, null)}
              today={today}
              cancelHref={evaluationsHref}
              attachments={renderAttachments({
                physicalEvaluationId: null,
                isEditing: true,
              })}
            />
          </>
        ) : (
          <>
            <p className="text-base text-muted-foreground">
              Todavía no se cargó la evaluación física de ingreso.
            </p>
            <LinkButton href={evaluationsHref}>Ver el huésped</LinkButton>
          </>
        )}
      </SectionSheet>
    );
  }

  const canUpdate =
    lockMessage === null &&
    hasPermission(access, "guests.physical_evaluations.update");
  return (
    <SectionSheet destination={GUESTS_DESTINATION} title={SCREEN_TITLE}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <GuestIdentity guest={guest} />
          <EvaluationHistory {...evaluation} />
        </div>
        {canUpdate && (
          <Button asChild className={DIALOG_BUTTON_CLASS_NAME}>
            <Link href={buildEditPhysicalEvaluationPath(guest.id)}>
              <HugeiconsIcon
                icon={PencilEdit02Icon}
                data-icon="inline-start"
                aria-hidden="true"
              />
              Modificar
            </Link>
          </Button>
        )}
      </div>
      {lockMessage && <LockNotice message={lockMessage} />}
      <PhysicalEvaluationForm
        guestId={guest.id}
        mode={{ kind: "view", version: evaluation.version }}
        initialEvaluation={evaluation.input}
        catalogs={await loadPhysicalEvaluationCatalogs(
          access,
          evaluation.savedSelections,
        )}
        today={today}
        cancelHref={evaluationsHref}
      />
      {renderAttachments({
        physicalEvaluationId: evaluation.id,
        isEditing: false,
      })}
      <LinkButton href={evaluationsHref}>Ver el huésped</LinkButton>
    </SectionSheet>
  );
}

// RF-FIS-02: la evaluación se corrige con modificar, en su propia pantalla.
async function EditPhysicalEvaluationContent({
  params,
  renderAttachments,
}: PhysicalEvaluationScreenProps) {
  const { access } = await requirePermission(
    "guests.physical_evaluations.update",
  );
  const { id } = await params;
  const guest = await findGuestSummary(id);
  if (!guest) {
    notFound();
  }
  const evaluation = await findPhysicalEvaluationOfGuest(guest.id);
  const viewHref = buildPhysicalEvaluationPath(guest.id);
  if (!evaluation) {
    redirect(viewHref);
  }
  const lockMessage = findGuestLockMessage(guest);
  if (lockMessage) {
    return (
      <SectionSheet destination={GUESTS_DESTINATION} title={EDIT_SCREEN_TITLE}>
        <GuestIdentity guest={guest} />
        <LockNotice message={lockMessage} />
        <LinkButton href={viewHref}>Ver la evaluación</LinkButton>
      </SectionSheet>
    );
  }
  const today = getBusinessDate(new Date());

  return (
    <SectionSheet destination={GUESTS_DESTINATION} title={EDIT_SCREEN_TITLE}>
      <div className="flex flex-col gap-1">
        <GuestIdentity guest={guest} />
        <EvaluationHistory {...evaluation} />
      </div>
      <PhysicalEvaluationForm
        guestId={guest.id}
        mode={{
          kind: "update",
          physicalEvaluationId: evaluation.id,
          version: evaluation.version,
        }}
        initialEvaluation={evaluation.input}
        catalogs={await loadPhysicalEvaluationCatalogs(
          access,
          evaluation.savedSelections,
        )}
        today={today}
        cancelHref={viewHref}
        attachments={renderAttachments({
          physicalEvaluationId: evaluation.id,
          isEditing: true,
        })}
      />
    </SectionSheet>
  );
}

export function PhysicalEvaluationScreen(props: PhysicalEvaluationScreenProps) {
  return (
    <Suspense
      fallback={
        <SectionSheet destination={GUESTS_DESTINATION} title={SCREEN_TITLE}>
          <LoadingStatus label="Cargando la evaluación física de ingreso…" />
        </SectionSheet>
      }
    >
      <PhysicalEvaluationContent {...props} />
    </Suspense>
  );
}

export function EditPhysicalEvaluationScreen(
  props: PhysicalEvaluationScreenProps,
) {
  return (
    <Suspense
      fallback={
        <SectionSheet
          destination={GUESTS_DESTINATION}
          title={EDIT_SCREEN_TITLE}
        >
          <LoadingStatus label="Cargando la evaluación física de ingreso…" />
        </SectionSheet>
      }
    >
      <EditPhysicalEvaluationContent {...props} />
    </Suspense>
  );
}
