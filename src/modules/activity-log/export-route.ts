import { forbidden } from "next/navigation";

import {
  CLIENT_IP_HEADER,
  hasPermission,
  requirePermission,
} from "@/modules/access";
import { respondWithSpreadsheet } from "@/platform/spreadsheet";

import {
  ACTIVITY_LOG_EXPORT_FILE_NAME,
  parseActivityLogListQuery,
} from "./schemas";
import { exportActivityLog } from "./service";

// RF-LOG-02 y RF-TAB-02: arma el Excel con la búsqueda de la dirección, lo registra y recién después lo entrega.
export async function handleActivityLogExportRequest(
  request: Request,
): Promise<Response> {
  const { access } = await requirePermission("admin.logs.export");
  if (!hasPermission(access, "admin.logs.view")) {
    forbidden();
  }
  const query = parseActivityLogListQuery(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  return respondWithSpreadsheet(ACTIVITY_LOG_EXPORT_FILE_NAME, () =>
    exportActivityLog(access.userId, query, {
      ipAddress: request.headers.get(CLIENT_IP_HEADER),
      userAgent: request.headers.get("user-agent"),
    }),
  );
}
