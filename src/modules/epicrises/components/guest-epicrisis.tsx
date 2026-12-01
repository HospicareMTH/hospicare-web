import { FileValidationIcon, LockedIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getCurrentUser, hasPermission } from "@/modules/access";
import { formatDate } from "@/platform/dates";

import {
  buildEpicrisisPath,
  buildNewEpicrisisPath,
  EPICRISIS_REASON_LABELS,
} from "../schemas";
import { findActiveEpicrisisSummary } from "../service";

// RF-EPI-02 y RF-EPI-07: la ficha explica por qué el registro no se puede cambiar, o deja emitir la epicrisis.
export async function GuestEpicrisis({
  guestId,
  isGuestAnnulled,
}: {
  guestId: string;
  isGuestAnnulled: boolean;
}) {
  const [epicrisis, { access }] = await Promise.all([
    findActiveEpicrisisSummary(guestId),
    getCurrentUser(),
  ]);

  if (!epicrisis) {
    const canIssue =
      !isGuestAnnulled && hasPermission(access, "epicrises.records.create");
    if (!canIssue) {
      return null;
    }
    return (
      <div>
        <Button asChild variant="outline" className={DIALOG_BUTTON_CLASS_NAME}>
          <Link href={buildNewEpicrisisPath(guestId)}>
            <HugeiconsIcon
              icon={FileValidationIcon}
              data-icon="inline-start"
              aria-hidden="true"
            />
            Emitir epicrisis
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <Alert>
      <HugeiconsIcon icon={LockedIcon} aria-hidden="true" />
      <AlertDescription className="flex flex-col gap-2 text-base sm:flex-row sm:items-center sm:justify-between">
        <span>
          Registro cerrado por la epicrisis del {formatDate(epicrisis.issuedAt)}{" "}
          ({EPICRISIS_REASON_LABELS[epicrisis.reason]}).
        </span>
        {hasPermission(access, "epicrises.records.view") && (
          <Link
            href={buildEpicrisisPath(epicrisis.id)}
            className="font-medium text-primary underline underline-offset-4"
          >
            Ver la epicrisis
          </Link>
        )}
      </AlertDescription>
    </Alert>
  );
}
