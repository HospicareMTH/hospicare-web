import { handleClinicalFolderPdfRequest } from "@/modules/clinical-folder";

export async function GET(
  request: Request,
  context: RouteContext<"/huespedes/[id]/carpeta">,
): Promise<Response> {
  const { id } = await context.params;
  return handleClinicalFolderPdfRequest(request, id);
}
