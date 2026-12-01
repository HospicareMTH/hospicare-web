import {
  AlertCircleIcon,
  PencilEdit02Icon,
  PrinterIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { LoadingStatus } from "@/components/shared/loading-status";
import { EPICRISES_DESTINATION } from "@/components/shared/navigation";
import { describeRecordAuthor } from "@/components/shared/record-author";
import { SectionSheet } from "@/components/shared/section-sheet";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { hasPermission, requirePermission } from "@/modules/access";
import { buildGuestPath } from "@/modules/guests";
import { formatDateTime } from "@/platform/dates";

import {
  buildEditEpicrisisPath,
  buildEpicrisisPdfPath,
  EPICRISES_PATH,
  EPICRISIS_STATUS_LABELS,
} from "../schemas";
import {
  type EpicrisisView,
  findEpicrisis,
  findEpicrisisAnnulBlock,
  findEpicrisisEditBlock,
} from "../service";
import { AnnulEpicrisisButton } from "./annul-epicrisis-button";
import { EpicrisisDetail } from "./epicrisis-detail";

const EPICRISIS_TITLE = "Epicrisis";

function RecordHistory({ epicrisis }: { epicrisis: EpicrisisView }) {
  const { lastUpdate } = epicrisis;
  return (
    <p className="text-base text-muted-foreground">
      Emitida el {formatDateTime(epicrisis.createdAt)} por{" "}
      {epicrisis.issuerName}
      {epicrisis.issuerLicenseNumber &&
        `, matrícula ${epicrisis.issuerLicenseNumber}`}
      .
      {lastUpdate &&
        ` Última modificación el ${formatDateTime(lastUpdate.occurredAt)} por ${describeRecordAuthor(lastUpdate.actorName)}.`}
    </p>
  );
}

function describeEditWindow(epicrisis: EpicrisisView): string | null {
  if (epicrisis.status === "editable") {
    return `hasta el ${formatDateTime(epicrisis.editableUntil)}.`;
  }
  if (epicrisis.status === "firm") {
    return `desde el ${formatDateTime(epicrisis.editableUntil)}: ya no se puede modificar ni anular.`;
  }
  return null;
}

function EpicrisisStatus({
  epicrisis,
  isIssuerOnly,
}: {
  epicrisis: EpicrisisView;
  isIssuerOnly: boolean;
}) {
  const editWindow = describeEditWindow(epicrisis);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge
        variant={epicrisis.status === "editable" ? "secondary" : "outline"}
      >
        {EPICRISIS_STATUS_LABELS[epicrisis.status]}
      </Badge>
      {editWindow && <p className="text-base">{editWindow}</p>}
      {isIssuerOnly && (
        <p className="text-base text-muted-foreground">
          Solo quien la emitió puede modificarla.
        </p>
      )}
    </div>
  );
}

async function EpicrisisContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { access } = await requirePermission("epicrises.records.view");
  const { id } = await params;
  const epicrisis = await findEpicrisis(id);
  if (!epicrisis) {
    notFound();
  }
  const canViewGuest = hasPermission(access, "guests.records.view");
  const editBlock = findEpicrisisEditBlock(access, epicrisis);
  const canAnnul = findEpicrisisAnnulBlock(access, epicrisis) === null;
  const guestFullName = `${epicrisis.guestFirstName} ${epicrisis.guestLastName}`;

  return (
    <SectionSheet destination={EPICRISES_DESTINATION} title={guestFullName}>
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <RecordHistory epicrisis={epicrisis} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap xl:shrink-0 xl:flex-nowrap">
          <Button
            asChild
            variant="outline"
            className={DIALOG_BUTTON_CLASS_NAME}
          >
            <Link href={EPICRISES_PATH}>Volver a Epicrisis</Link>
          </Button>
          {canViewGuest && (
            <Button
              asChild
              variant="outline"
              className={DIALOG_BUTTON_CLASS_NAME}
            >
              <Link href={buildGuestPath(epicrisis.guestId)}>Ver huésped</Link>
            </Button>
          )}
          <Button
            asChild
            variant="outline"
            className={DIALOG_BUTTON_CLASS_NAME}
          >
            <a
              href={buildEpicrisisPdfPath(epicrisis.id)}
              target="_blank"
              rel="noopener"
            >
              <HugeiconsIcon
                icon={PrinterIcon}
                data-icon="inline-start"
                aria-hidden="true"
              />
              Imprimir
            </a>
          </Button>
          {canAnnul && (
            <AnnulEpicrisisButton
              epicrisis={{ id: epicrisis.id, guestFullName }}
            />
          )}
          {editBlock === null && (
            <Button asChild className={DIALOG_BUTTON_CLASS_NAME}>
              <Link href={buildEditEpicrisisPath(epicrisis.id)}>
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
      {epicrisis.annulment ? (
        <Alert>
          <HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
          <AlertDescription className="flex flex-col gap-1 text-base">
            <span>
              Anulada el {formatDateTime(epicrisis.annulment.occurredAt)} por{" "}
              {describeRecordAuthor(epicrisis.annulment.actorName)}. Se puede
              consultar e imprimir, pero ya no se puede modificar.
            </span>
            <span className="whitespace-pre-line">
              Motivo: {epicrisis.annulment.reason}
            </span>
          </AlertDescription>
        </Alert>
      ) : (
        <EpicrisisStatus
          epicrisis={epicrisis}
          isIssuerOnly={editBlock === "notIssuer"}
        />
      )}
      <EpicrisisDetail epicrisis={epicrisis} />
    </SectionSheet>
  );
}

export function EpicrisisScreen({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <SectionSheet
          destination={EPICRISES_DESTINATION}
          title={EPICRISIS_TITLE}
        >
          <LoadingStatus label="Cargando la epicrisis…" />
        </SectionSheet>
      }
    >
      <EpicrisisContent params={params} />
    </Suspense>
  );
}
