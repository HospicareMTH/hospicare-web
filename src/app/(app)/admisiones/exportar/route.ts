import { handleAdmissionInterviewsExportRequest } from "@/modules/admissions";

export function GET(request: Request): Promise<Response> {
  return handleAdmissionInterviewsExportRequest(request);
}
