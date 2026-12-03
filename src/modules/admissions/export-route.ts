import { forbidden } from "next/navigation";

import {
  CLIENT_IP_HEADER,
  hasPermission,
  requirePermission,
} from "@/modules/access";
import { respondWithSpreadsheet } from "@/platform/spreadsheet";

import {
  ADMISSION_INTERVIEWS_EXPORT_FILE_NAME,
  parseAdmissionInterviewListQuery,
} from "./schemas";
import { exportAdmissionInterviews } from "./service";

// RF-ENT-01 y RF-TAB-02: arma el Excel con la búsqueda de la dirección, lo registra y recién después lo entrega.
export async function handleAdmissionInterviewsExportRequest(
  request: Request,
): Promise<Response> {
  const { access } = await requirePermission("admissions.interviews.export");
  if (!hasPermission(access, "admissions.interviews.view")) {
    forbidden();
  }
  const query = parseAdmissionInterviewListQuery(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  return respondWithSpreadsheet(ADMISSION_INTERVIEWS_EXPORT_FILE_NAME, () =>
    exportAdmissionInterviews(access.userId, query, {
      ipAddress: request.headers.get(CLIENT_IP_HEADER),
      userAgent: request.headers.get("user-agent"),
    }),
  );
}
