import { forbidden } from "next/navigation";

import {
  CLIENT_IP_HEADER,
  hasPermission,
  requirePermission,
} from "@/modules/access";
import { respondWithSpreadsheet } from "@/platform/spreadsheet";

import { EPICRISES_EXPORT_FILE_NAME, parseEpicrisisListQuery } from "./schemas";
import { exportEpicrises } from "./service";

// RF-EPI-01 y RF-TAB-02: arma el Excel con la búsqueda de la dirección, lo registra y recién después lo entrega.
export async function handleEpicrisesExportRequest(
  request: Request,
): Promise<Response> {
  const { access } = await requirePermission("epicrises.records.export");
  if (!hasPermission(access, "epicrises.records.view")) {
    forbidden();
  }
  const query = parseEpicrisisListQuery(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  return respondWithSpreadsheet(EPICRISES_EXPORT_FILE_NAME, () =>
    exportEpicrises(access.userId, query, {
      ipAddress: request.headers.get(CLIENT_IP_HEADER),
      userAgent: request.headers.get("user-agent"),
    }),
  );
}
