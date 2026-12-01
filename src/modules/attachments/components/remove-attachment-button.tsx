"use client";

import { Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";

import { ConfirmActionDialog } from "@/components/shared/confirm-action-dialog";
import { Button } from "@/components/ui/button";

import { removeAttachmentAction } from "../actions";

const REMOVAL_DESCRIPTION =
  "Deja de verse en esta entrevista y no se puede recuperar desde la aplicación. El archivo se conserva guardado y la eliminación queda en el registro de actividad.";

export function RemoveAttachmentButton({
  attachmentId,
  fileName,
}: {
  attachmentId: string;
  fileName: string;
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
          description={REMOVAL_DESCRIPTION}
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
