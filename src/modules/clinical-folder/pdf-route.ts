import { forbidden } from "next/navigation";

import {
  CLIENT_IP_HEADER,
  hasPermission,
  requirePermission,
} from "@/modules/access";
import { findGuestPrint, GUEST_REJECTION_MESSAGES } from "@/modules/guests";

import {
  buildClinicalFolderFileName,
  renderClinicalFolderPdf,
} from "./pdf/folder-pdf";
import { loadClinicalFolder, recordClinicalFolderPrint } from "./service";

// RNF-06 y SC-08: un PDF clínico no se guarda en ninguna caché. RNF-20: tampoco se indexa.
const PRIVATE_DOCUMENT_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

const UNAVAILABLE_MESSAGE =
  "No pudimos preparar la carpeta. Volvé a intentarlo.";

function textResponse(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: {
      ...PRIVATE_DOCUMENT_HEADERS,
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

// RF-DOC-02 y RF-DOC-06: genera la carpeta, registra la impresión y recién después la entrega.
export async function handleClinicalFolderPdfRequest(
  request: Request,
  guestId: string,
): Promise<Response> {
  const { name, access } = await requirePermission("guests.folders.print");
  if (!hasPermission(access, "guests.records.view")) {
    forbidden();
  }
  const guest = await findGuestPrint(guestId);
  if (!guest) {
    return textResponse(GUEST_REJECTION_MESSAGES.notFound, 404);
  }
  try {
    const folder = await loadClinicalFolder(access, guest, name);
    const {
      pdf,
      pageCount,
      includedAttachmentCount,
      unprintableAttachmentCount,
    } = await renderClinicalFolderPdf(folder);
    await recordClinicalFolderPrint(
      access.userId,
      guest.guest.id,
      {
        ipAddress: request.headers.get(CLIENT_IP_HEADER),
        userAgent: request.headers.get("user-agent"),
      },
      { pageCount, includedAttachmentCount, unprintableAttachmentCount },
    );
    // Se entrega sin copiarlo: con sus anexos puede pesar cientos de MB.
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(pdf);
        controller.close();
      },
    });
    return new Response(body, {
      headers: {
        ...PRIVATE_DOCUMENT_HEADERS,
        "Content-Type": "application/pdf",
        "Content-Length": String(pdf.byteLength),
        "Content-Disposition": `inline; filename="${buildClinicalFolderFileName(folder)}"`,
      },
    });
  } catch (error) {
    console.error("No se pudo entregar la carpeta de un huésped.", error);
    return textResponse(UNAVAILABLE_MESSAGE, 500);
  }
}
