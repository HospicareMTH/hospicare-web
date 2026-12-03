import { forbidden } from "next/navigation";

import {
  CLIENT_IP_HEADER,
  hasPermission,
  requirePermission,
} from "@/modules/access";
import { respondWithSpreadsheet } from "@/platform/spreadsheet";

import { GUESTS_EXPORT_FILE_NAME, parseGuestListQuery } from "./schemas";
import { exportGuests } from "./service";

// RF-HUE-01 y RF-TAB-02: arma el Excel con la búsqueda de la dirección, lo registra y recién después lo entrega.
export async function handleGuestsExportRequest(
  request: Request,
): Promise<Response> {
  const { access } = await requirePermission("guests.records.export");
  if (!hasPermission(access, "guests.records.view")) {
    forbidden();
  }
  const query = parseGuestListQuery(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  return respondWithSpreadsheet(GUESTS_EXPORT_FILE_NAME, () =>
    exportGuests(access.userId, query, {
      ipAddress: request.headers.get(CLIENT_IP_HEADER),
      userAgent: request.headers.get("user-agent"),
    }),
  );
}
