import { CLIENT_IP_HEADER, requirePermission } from "@/modules/access";

import {
  buildMedicalOrderPdfContent,
  buildMedicalOrderPdfFileName,
  renderMedicalOrderPdf,
} from "./pdf/medical-order-pdf";
import {
  findMedicalOrderDocument,
  MEDICAL_ORDER_REJECTION_MESSAGES,
  recordMedicalOrderPrint,
} from "./service";

// RNF-06 y SC-08: un PDF clínico no se guarda en ninguna caché. RNF-20: tampoco se indexa.
const PRIVATE_DOCUMENT_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

const UNAVAILABLE_MESSAGE =
  "No pudimos preparar el PDF de la indicación. Volvé a intentarlo.";

function textResponse(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: {
      ...PRIVATE_DOCUMENT_HEADERS,
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

// RF-IND-08 y RF-DOC-07: genera el PDF, registra la impresión y recién después lo entrega.
export async function handleMedicalOrderPdfRequest(
  request: Request,
  guestId: string,
  medicalOrderId: string,
): Promise<Response> {
  const { access } = await requirePermission("guests.medical_orders.view");
  const medicalOrder = await findMedicalOrderDocument(guestId, medicalOrderId);
  if (!medicalOrder) {
    return textResponse(MEDICAL_ORDER_REJECTION_MESSAGES.notAvailable, 404);
  }
  try {
    const pdf = await renderMedicalOrderPdf(
      buildMedicalOrderPdfContent(medicalOrder),
    );
    await recordMedicalOrderPrint(access.userId, medicalOrder.id, {
      ipAddress: request.headers.get(CLIENT_IP_HEADER),
      userAgent: request.headers.get("user-agent"),
    });
    return new Response(new Uint8Array(pdf), {
      headers: {
        ...PRIVATE_DOCUMENT_HEADERS,
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${buildMedicalOrderPdfFileName(medicalOrder)}"`,
      },
    });
  } catch (error) {
    console.error("No se pudo entregar el PDF de una indicación.", error);
    return textResponse(UNAVAILABLE_MESSAGE, 500);
  }
}
