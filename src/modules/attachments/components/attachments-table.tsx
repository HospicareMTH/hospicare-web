import { FileAttachmentIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { describeRecordAuthor } from "@/components/shared/record-author";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/platform/dates";

import { type AttachmentTargetKind, buildAttachmentPath } from "../schemas";
import type { AttachmentView } from "../service";
import { ATTACHMENT_TARGET_TEXTS } from "./attachment-target-texts";
import { RemoveAttachmentButton } from "./remove-attachment-button";

export function AttachmentsTable({
  attachments,
  targetKind,
  canRemove,
}: {
  attachments: AttachmentView[];
  targetKind: AttachmentTargetKind;
  canRemove: boolean;
}) {
  const texts = ATTACHMENT_TARGET_TEXTS[targetKind];
  if (attachments.length === 0) {
    return (
      <Empty className="rounded-xl border border-dashed border-input/60">
        <EmptyHeader>
          <EmptyMedia
            variant="icon"
            className="size-12 rounded-full text-primary"
          >
            <HugeiconsIcon
              icon={FileAttachmentIcon}
              className="size-6"
              aria-hidden="true"
            />
          </EmptyMedia>
          <EmptyDescription className="text-base text-foreground">
            {texts.emptyMessage}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border">
      <Table className="text-base">
        <TableHeader className="bg-muted/60">
          <TableRow className="hover:bg-transparent">
            <TableHead className="font-semibold text-foreground">
              Nombre
            </TableHead>
            <TableHead className="hidden font-semibold text-foreground md:table-cell">
              Tipo
            </TableHead>
            <TableHead className="hidden text-right font-semibold text-foreground md:table-cell">
              Tamaño
            </TableHead>
            <TableHead className="hidden font-semibold text-foreground lg:table-cell">
              Subido por
            </TableHead>
            <TableHead className="text-right font-semibold text-foreground">
              Fecha
            </TableHead>
            {canRemove && (
              <TableHead className="w-0">
                <span className="sr-only">Acciones</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {attachments.map((attachment) => {
            const uploadedBy = describeRecordAuthor(attachment.uploadedByName);
            return (
              <TableRow key={attachment.id} className="h-11">
                <TableCell className="whitespace-normal">
                  <a
                    href={buildAttachmentPath(attachment.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium break-all text-primary underline-offset-4 hover:underline"
                  >
                    <span className="sr-only">Abrir </span>
                    {attachment.fileName}
                    <span className="sr-only">
                      {" "}
                      (se abre en una pestaña nueva)
                    </span>
                  </a>
                  <span className="block text-sm text-muted-foreground lg:hidden">
                    <span className="md:hidden">
                      {attachment.typeLabel} · {attachment.sizeLabel} ·{" "}
                    </span>
                    Subido por {uploadedBy}
                  </span>
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  {attachment.typeLabel}
                </TableCell>
                <TableCell className="hidden text-right tabular-nums md:table-cell">
                  {attachment.sizeLabel}
                </TableCell>
                <TableCell className="hidden whitespace-normal lg:table-cell">
                  {uploadedBy}
                </TableCell>
                <TableCell className="text-right whitespace-normal tabular-nums">
                  {formatDateTime(attachment.uploadedAt)}
                </TableCell>
                {canRemove && (
                  <TableCell className="text-right">
                    <RemoveAttachmentButton
                      attachmentId={attachment.id}
                      fileName={attachment.fileName}
                      description={texts.removalDescription}
                    />
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
