import { forbidden } from "next/navigation";

import {
  CLIENT_IP_HEADER,
  getCurrentUser,
  hasPermission,
} from "@/modules/access";

import {
  ATTACHMENT_VIEW_PERMISSIONS,
  createAttachmentOpenUrl,
  findAttachmentToOpen,
  recordAttachmentOpen,
} from "./service";

// RNF-06: ni la redirección ni sus avisos se guardan en una caché.
const PRIVATE_RESPONSE_HEADERS = { "Cache-Control": "private, no-store" };

const NOT_FOUND_MESSAGE =
  "No encontramos este adjunto. Volvé a la entrevista y buscalo en la pestaña Adjuntos.";
const UNAVAILABLE_MESSAGE = "No pudimos abrir el adjunto. Volvé a intentarlo.";
const REDIRECT_STATUS = 302;

function textResponse(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: {
      ...PRIVATE_RESPONSE_HEADERS,
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

// RF-ADJ-05 y SA-03: valida el permiso, registra la apertura y recién después entrega el enlace firmado.
export async function handleAttachmentOpenRequest(
  request: Request,
  attachmentId: string,
): Promise<Response> {
  const { access } = await getCurrentUser();
  const canViewSomeAttachments = ATTACHMENT_VIEW_PERMISSIONS.some(
    (permission) => hasPermission(access, permission),
  );
  if (!canViewSomeAttachments) {
    forbidden();
  }
  const attachment = await findAttachmentToOpen(attachmentId);
  if (!attachment) {
    return textResponse(NOT_FOUND_MESSAGE, 404);
  }
  if (!hasPermission(access, attachment.requiredPermission)) {
    forbidden();
  }
  try {
    const openUrl = await createAttachmentOpenUrl(attachment);
    await recordAttachmentOpen(access.userId, attachment.id, {
      ipAddress: request.headers.get(CLIENT_IP_HEADER),
      userAgent: request.headers.get("user-agent"),
    });
    return new Response(null, {
      status: REDIRECT_STATUS,
      headers: { ...PRIVATE_RESPONSE_HEADERS, Location: openUrl },
    });
  } catch (error) {
    console.error("No se pudo abrir un adjunto.", error);
    return textResponse(UNAVAILABLE_MESSAGE, 500);
  }
}
