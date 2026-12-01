import { handleAttachmentOpenRequest } from "@/modules/attachments";

export async function GET(
  request: Request,
  context: RouteContext<"/adjuntos/[id]">,
): Promise<Response> {
  const { id } = await context.params;
  return handleAttachmentOpenRequest(request, id);
}
