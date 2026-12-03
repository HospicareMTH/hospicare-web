import { handleEpicrisesExportRequest } from "@/modules/epicrises";

export function GET(request: Request): Promise<Response> {
  return handleEpicrisesExportRequest(request);
}
