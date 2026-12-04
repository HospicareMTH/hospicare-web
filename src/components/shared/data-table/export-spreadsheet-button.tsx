"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { ExcelIcon } from "@/components/shared/excel-icon";
import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { LIST_PARAMETERS } from "@/platform/list-query";

export const EXPORT_BUTTON_LABEL = "Exportar a Excel";
export const EXPORT_PREPARING_LABEL = "Preparando el archivo…";
export const EXPORT_FAILED_MESSAGE =
  "No pudimos preparar el archivo de Excel. Volvé a intentarlo.";
export const EXPORT_FORBIDDEN_MESSAGE =
  "No tenés permiso para exportar este listado.";

const FORBIDDEN_STATUS = 403;
const FILE_NAME_PATTERN = /filename="([^"]+)"/;
const FALLBACK_FILE_NAME = "listado.xlsx";

// La página y las filas por página no cambian qué filas se exportan.
function buildExportHref(exportPath: string, searchParams: URLSearchParams) {
  const exportParams = new URLSearchParams(searchParams);
  exportParams.delete(LIST_PARAMETERS.page);
  exportParams.delete(LIST_PARAMETERS.pageSize);
  const queryString = exportParams.toString();
  return queryString ? `${exportPath}?${queryString}` : exportPath;
}

function saveFile(file: Blob, fileName: string) {
  const fileUrl = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = fileUrl;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(fileUrl);
}

// RF-TAB-02: pide al servidor todas las filas de la búsqueda actual y las descarga.
export function ExportSpreadsheetButton({
  exportPath,
}: {
  exportPath: string;
}) {
  const searchParams = useSearchParams();
  const [isPreparing, setIsPreparing] = useState(false);

  async function exportList() {
    setIsPreparing(true);
    try {
      const response = await fetch(buildExportHref(exportPath, searchParams));
      if (!response.ok) {
        toast.error(
          response.status === FORBIDDEN_STATUS
            ? EXPORT_FORBIDDEN_MESSAGE
            : EXPORT_FAILED_MESSAGE,
        );
        return;
      }
      const fileName =
        FILE_NAME_PATTERN.exec(
          response.headers.get("Content-Disposition") ?? "",
        )?.[1] ?? FALLBACK_FILE_NAME;
      saveFile(await response.blob(), fileName);
    } catch (error) {
      console.error("No se pudo descargar la exportación del listado.", error);
      toast.error(EXPORT_FAILED_MESSAGE);
    } finally {
      setIsPreparing(false);
    }
  }

  const label = isPreparing ? EXPORT_PREPARING_LABEL : EXPORT_BUTTON_LABEL;

  // RF-TAB-01: en el teléfono queda solo el ícono, con el mismo nombre accesible.
  return (
    <Button
      type="button"
      variant="outline"
      aria-label={label}
      className={cn(DIALOG_BUTTON_CLASS_NAME, "max-sm:w-10 max-sm:px-0")}
      disabled={isPreparing}
      onClick={exportList}
    >
      {isPreparing ? (
        <Spinner data-icon="inline-start" aria-hidden="true" />
      ) : (
        <ExcelIcon className="size-5" />
      )}
      <span className="max-sm:hidden">{label}</span>
    </Button>
  );
}
