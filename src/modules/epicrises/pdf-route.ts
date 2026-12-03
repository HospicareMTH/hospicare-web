import { CLIENT_IP_HEADER, requirePermission } from "@/modules/access";

import {
  buildEpicrisisPdfFileName,
  renderEpicrisisPdf,
} from "./pdf/epicrisis-pdf";
import {
  EPICRISIS_REJECTION_MESSAGES,
  findEpicrisis,
  recordEpicrisisPrint,
} from "./service";

// RNF-06 y SC-08: un PDF clínico no se guarda en ninguna caché. RNF-20: tampoco se indexa.
const PRIVATE_DOCUMENT_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

const UNAVAILABLE_MESSAGE =
  "No pudimos preparar el PDF de la epicrisis. Volvé a intentarlo.";

function textResponse(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: {
      ...PRIVATE_DOCUMENT_HEADERS,
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

// RF-EPI-10 y RF-DOC-01: genera el PDF, registra la impresión y recién después lo entrega.
export async function handleEpicrisisPdfRequest(
  request: Request,
  epicrisisId: string,
): Promise<Response> {
  const { access } = await requirePermission("epicrises.records.view");
  const epicrisis = await findEpicrisis(epicrisisId);
  if (!epicrisis) {
    return textResponse(EPICRISIS_REJECTION_MESSAGES.notFound, 404);
  }
  try {
    const pdf = await renderEpicrisisPdf(epicrisis);
    await recordEpicrisisPrint(access.userId, epicrisis.id, {
      ipAddress: request.headers.get(CLIENT_IP_HEADER),
      userAgent: request.headers.get("user-agent"),
    });
    return new Response(new Uint8Array(pdf), {
      headers: {
        ...PRIVATE_DOCUMENT_HEADERS,
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${buildEpicrisisPdfFileName(epicrisis)}"`,
      },
    });
  } catch (error) {
    console.error("No se pudo entregar el PDF de una epicrisis.", error);
    return textResponse(UNAVAILABLE_MESSAGE, 500);
  }
}
