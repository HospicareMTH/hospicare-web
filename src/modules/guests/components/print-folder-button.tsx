"use client";

import { PrinterIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

import { type LoadFolderPrintOptions, PRINT_FOLDER_LABEL } from "../schemas";
import { useFolderPrint } from "./print-folder-dialog";

export function PrintFolderButton({
  guestId,
  loadFolderPrintOptions,
}: {
  guestId: string;
  loadFolderPrintOptions: LoadFolderPrintOptions;
}) {
  const { isLoading, printFolder, dialog } = useFolderPrint(
    loadFolderPrintOptions,
  );
  return (
    <>
      <Button
        variant="outline"
        className={DIALOG_BUTTON_CLASS_NAME}
        disabled={isLoading}
        onClick={() => printFolder(guestId)}
      >
        {isLoading ? (
          <Spinner data-icon="inline-start" aria-hidden="true" />
        ) : (
          <HugeiconsIcon
            icon={PrinterIcon}
            data-icon="inline-start"
            aria-hidden="true"
          />
        )}
        {PRINT_FOLDER_LABEL}
      </Button>
      {dialog}
    </>
  );
}
