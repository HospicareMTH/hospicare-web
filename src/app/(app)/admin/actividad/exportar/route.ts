import { handleActivityLogExportRequest } from "@/modules/activity-log";

export function GET(request: Request): Promise<Response> {
  return handleActivityLogExportRequest(request);
}
