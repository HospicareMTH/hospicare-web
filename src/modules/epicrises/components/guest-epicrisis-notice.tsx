import { LockedIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { getCurrentUser, hasPermission } from "@/modules/access";
import { formatDate } from "@/platform/dates";

import { buildEpicrisisPath, EPICRISIS_REASON_LABELS } from "../schemas";
import { findActiveEpicrisisSummary } from "../service";

// RF-EPI-02 y RF-EPI-07: la ficha explica por qué el registro no se puede cambiar.
export async function GuestEpicrisisNotice({ guestId }: { guestId: string }) {
  const epicrisis = await findActiveEpicrisisSummary(guestId);
  if (!epicrisis) {
    return null;
  }
  const { access } = await getCurrentUser();
  const canViewEpicrisis = hasPermission(access, "epicrises.records.view");

  return (
    <Alert>
      <HugeiconsIcon icon={LockedIcon} aria-hidden="true" />
      <AlertDescription className="flex flex-col gap-2 text-base sm:flex-row sm:items-center sm:justify-between">
        <span>
          Registro cerrado por la epicrisis del {formatDate(epicrisis.issuedAt)}{" "}
          ({EPICRISIS_REASON_LABELS[epicrisis.reason]}).
        </span>
        {canViewEpicrisis && (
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
