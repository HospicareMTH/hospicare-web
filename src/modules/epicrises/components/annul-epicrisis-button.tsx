"use client";

import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { Button } from "@/components/ui/button";

import {
  AnnulEpicrisisDialog,
  type EpicrisisToAnnul,
} from "./annul-epicrisis-dialog";

export function AnnulEpicrisisButton({
  epicrisis,
}: {
  epicrisis: EpicrisisToAnnul;
}) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  return (
    <>
      <Button
        variant="destructive"
        onClick={() => setIsDialogOpen(true)}
        className={DIALOG_BUTTON_CLASS_NAME}
      >
        <HugeiconsIcon
          icon={Cancel01Icon}
          data-icon="inline-start"
          aria-hidden="true"
        />
        Anular
      </Button>
      {isDialogOpen && (
        <AnnulEpicrisisDialog
          epicrisis={epicrisis}
          onClose={() => setIsDialogOpen(false)}
        />
      )}
    </>
  );
}
