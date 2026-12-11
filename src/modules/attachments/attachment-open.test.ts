// @vitest-environment node

import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { recordDocumentAccess } from "@/modules/audit";
import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import { createAttachmentUploadUrl } from "@/platform/object-storage";
import {
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";

import { handleAttachmentOpenRequest } from "./open-route";
import type { AttachmentContentType } from "./tables";
import { attachments } from "./tables";
import {
  buildFictitiousAttachment,
  insertFictitiousInterviewId,
} from "./test-fixtures";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("@/modules/audit", async (importOriginal) => {
  const audit = await importOriginal<typeof import("@/modules/audit")>();
  return { ...audit, recordDocumentAccess: vi.fn(audit.recordDocumentAccess) };
});

const CLIENT_IP = "203.0.113.60";
const UNKNOWN_ATTACHMENT_ID = "00000000-0000-4000-8000-000000000099";
const FICTITIOUS_CONTENT = "%PDF-1.7 estudio ficticio";
const NOT_FOUND_MESSAGE =
  "No encontramos este adjunto. Volvé al registro y buscalo en la lista de adjuntos.";

type AccessEntry = {
  action: string;
  operation: string;
  resource: string;
  actor_user_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
};

function buildRequest(attachmentId: string): Request {
  return new Request(`http://localhost/adjuntos/${attachmentId}`, {
    headers: {
      "cf-connecting-ip": CLIENT_IP,
      "user-agent": "Navegador de prueba",
    },
  });
}

async function listOpenEntries(attachmentId: string): Promise<AccessEntry[]> {
  const result = await getDatabase().execute<AccessEntry>(
    sql`select action, operation, resource, actor_user_id, ip_address, user_agent
        from audit_log
        where resource_id = ${attachmentId} and action = 'attachment.opened'
        order by id`,
  );
  return result.rows;
}

async function insertStoredAttachment(
  fileName: string,
  contentType: AttachmentContentType,
): Promise<string> {
  const objectKey = `pruebas/${randomUUID()}`;
  const content = new Blob([FICTITIOUS_CONTENT]);
  const uploadUrl = await createAttachmentUploadUrl({
    objectKey,
    contentType,
    sizeBytes: content.size,
    expiresInSeconds: 60,
  });
  const upload = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: content,
  });
  if (!upload.ok) {
    throw new Error(`El almacenamiento rechazó la carga (${upload.status}).`);
  }
  const [attachment] = await getDatabase()
    .insert(attachments)
    .values(
      buildFictitiousAttachment({
        objectKey,
        fileName,
        contentType,
        sizeBytes: content.size,
        admissionInterviewId: await insertFictitiousInterviewId(),
      }),
    )
    .returning({ id: attachments.id });
  if (!attachment) {
    throw new Error("No se creó el adjunto de prueba.");
  }
  return attachment.id;
}

function findLocation(response: Response): string {
  const location = response.headers.get("location");
  if (!location) {
    throw new Error("La respuesta no redirige al archivo.");
  }
  return location;
}

describe("adjuntos: apertura", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-ADJ-05, SA-03: registra la apertura y redirige al archivo con un enlace firmado", async () => {
    const actorUserId = await signInAsSuperUser();
    const attachmentId = await insertStoredAttachment(
      "estudio de tórax.pdf",
      "application/pdf",
    );

    const response = await handleAttachmentOpenRequest(
      buildRequest(attachmentId),
      attachmentId,
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await listOpenEntries(attachmentId)).toEqual([
      {
        action: "attachment.opened",
        operation: "access",
        resource: "attachment",
        actor_user_id: actorUserId,
        ip_address: CLIENT_IP,
        user_agent: "Navegador de prueba",
      },
    ]);
    const file = await fetch(findLocation(response));
    expect(file.ok).toBe(true);
    expect(await file.text()).toBe(FICTITIOUS_CONTENT);
    expect(file.headers.get("content-disposition")).toBe(
      `inline; filename="estudio de t_rax.pdf"; filename*=UTF-8''estudio%20de%20t%C3%B3rax.pdf`,
    );
  });

  it("RF-ADJ-05: Word y Excel se descargan en lugar de abrirse en el navegador", async () => {
    await signInAsSuperUser();
    const attachmentId = await insertStoredAttachment(
      "nota.docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );

    const response = await handleAttachmentOpenRequest(
      buildRequest(attachmentId),
      attachmentId,
    );
    const file = await fetch(findLocation(response));

    expect(file.headers.get("content-disposition")).toMatch(/^attachment;/);
  });

  it("RF-ADJ-03: un adjunto eliminado o inexistente no se abre ni se registra", async () => {
    await signInAsSuperUser();
    const attachmentId = await insertStoredAttachment(
      "estudio.pdf",
      "application/pdf",
    );
    await getDatabase()
      .update(attachments)
      .set({ removedAt: attachments.uploadedAt })
      .where(eq(attachments.id, attachmentId));

    for (const candidateId of [
      attachmentId,
      UNKNOWN_ATTACHMENT_ID,
      "no-es-un-id",
    ]) {
      const response = await handleAttachmentOpenRequest(
        buildRequest(candidateId),
        candidateId,
      );
      expect(response.status).toBe(404);
      await expect(response.text()).resolves.toBe(NOT_FOUND_MESSAGE);
    }
    expect(await listOpenEntries(attachmentId)).toEqual([]);
  });

  it("RN-14: sin permiso de ver adjuntos de entrevistas, el servidor rechaza abrirlos", async () => {
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
    await signInAsSuperUser();
    const attachmentId = await insertStoredAttachment(
      "estudio.pdf",
      "application/pdf",
    );
    await restrictSignedInUserTo(["admissions.interviews.view"]);

    await expect(
      handleAttachmentOpenRequest(buildRequest(attachmentId), attachmentId),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    expect(await listOpenEntries(attachmentId)).toEqual([]);
  });

  it("SA-03: si no se puede registrar la apertura, no entrega el enlace", async () => {
    await signInAsSuperUser();
    const attachmentId = await insertStoredAttachment(
      "estudio.pdf",
      "application/pdf",
    );
    vi.mocked(recordDocumentAccess).mockRejectedValueOnce(
      new Error("Falla simulada del registro de actividad."),
    );
    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);

    const response = await handleAttachmentOpenRequest(
      buildRequest(attachmentId),
      attachmentId,
    );

    expect(response.status).toBe(500);
    expect(response.headers.get("location")).toBeNull();
    await expect(response.text()).resolves.toBe(
      "No pudimos abrir el adjunto. Volvé a intentarlo.",
    );
  });
});
