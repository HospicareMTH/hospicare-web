import { handleEpicrisisPdfRequest } from "@/modules/epicrises";

export async function GET(
  request: Request,
  context: RouteContext<"/epicrisis/[id]/pdf">,
): Promise<Response> {
  const { id } = await context.params;
  return handleEpicrisisPdfRequest(request, id);
}
