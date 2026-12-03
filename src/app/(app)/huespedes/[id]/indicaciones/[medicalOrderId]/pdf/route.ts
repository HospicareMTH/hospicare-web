import { handleMedicalOrderPdfRequest } from "@/modules/medical-orders";

export async function GET(
  request: Request,
  context: RouteContext<"/huespedes/[id]/indicaciones/[medicalOrderId]/pdf">,
): Promise<Response> {
  const { id, medicalOrderId } = await context.params;
  return handleMedicalOrderPdfRequest(request, id, medicalOrderId);
}
