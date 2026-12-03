import { handleGuestsExportRequest } from "@/modules/guests";

export function GET(request: Request): Promise<Response> {
  return handleGuestsExportRequest(request);
}
