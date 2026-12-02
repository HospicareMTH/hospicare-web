"use client";

import { Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";

import { ConfirmActionDialog } from "@/components/shared/confirm-action-dialog";
import { Button } from "@/components/ui/button";

import { removeAttachmentAction } from "../actions";

export function RemoveAttachmentButton({
  attachmentId,
  fileName,
  description,
}: {
  attachmentId: string;
  fileName: string;
  description: string;
}) {
  const [isConfirming, setIsConfirming] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        aria-label={`Eliminar ${fileName}`}
        className="size-10 text-base text-destructive hover:text-destructive md:w-auto md:px-3"
        onClick={() => setIsConfirming(true)}
      >
        <HugeiconsIcon
          icon={Delete02Icon}
          data-icon="inline-start"
          aria-hidden="true"
        />
        <span className="hidden md:inline">Eliminar</span>
      </Button>
      {isConfirming && (
        <ConfirmActionDialog
          icon={Delete02Icon}
          title={`¿Eliminar ${fileName}?`}
          description={description}
          confirmLabel="Eliminar adjunto"
          pendingLabel="Eliminando…"
          successMessage={`Se eliminó ${fileName}.`}
          isDestructive
          action={() => removeAttachmentAction(attachmentId)}
          onClose={() => setIsConfirming(false)}
        />
      )}
    </>
  );
}
