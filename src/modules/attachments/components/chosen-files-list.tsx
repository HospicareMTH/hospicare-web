import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { ReactNode } from "react";

import { formatFileSize, labelContentType } from "../schemas";
import type { ChosenFile } from "./attachment-uploads";

export function ChosenFilesList({
  label,
  chosenFiles,
  renderAction,
}: {
  label: string;
  chosenFiles: readonly ChosenFile[];
  renderAction?: (chosenFile: ChosenFile, index: number) => ReactNode;
}) {
  return (
    <ul aria-label={label} className="flex flex-col divide-y rounded-xl border">
      {chosenFiles.map((chosenFile, index) => (
        <li
          key={`${chosenFile.fileName}-${index}`}
          className="flex items-center gap-3 px-3 py-2 text-base"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="font-medium break-all">{chosenFile.fileName}</span>
            {chosenFile.problem ? (
              <span className="flex items-start gap-2 text-destructive">
                <HugeiconsIcon
                  icon={AlertCircleIcon}
                  className="mt-1 size-4 shrink-0"
                  aria-hidden="true"
                />
                {chosenFile.problem}
              </span>
            ) : (
              <span className="text-muted-foreground">
                {chosenFile.contentType
                  ? labelContentType(chosenFile.contentType)
                  : null}{" "}
                · {formatFileSize(chosenFile.sizeBytes)}
              </span>
            )}
          </div>
          {renderAction?.(chosenFile, index)}
        </li>
      ))}
    </ul>
  );
}
