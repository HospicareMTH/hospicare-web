// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";
import { closeGuestWithEpicrisis } from "@/testing/epicrisis-closure";

import {
  completeAttachmentUploadAction,
  requestAttachmentUploadsAction,
} from "./actions";
import type { AttachmentFile } from "./schemas";
import {
  ATTACHMENT_REJECTION_MESSAGES,
  completeAttachmentUpload,
  listAttachmentsOfTarget,
  type PreparedUpload,
  requestAttachmentUploads,
} from "./service";
import {
  annulFictitiousInterview,
  createActorUserId,
  insertFictitiousGuestOfInterview,
  insertFictitiousInterviewId,
} from "./test-fixtures";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const FICTITIOUS_CONTENT = new Blob(["%PDF-1.7 estudio ficticio"]);
const FICTITIOUS_FILE: AttachmentFile = {
  fileName: "estudio-ficticio.pdf",
  contentType: "application/pdf",
  sizeBytes: FICTITIOUS_CONTENT.size,
};
const NONEXISTENT_INTERVIEW_ID = "00000000-0000-4000-8000-000000000000";
const SECOND_ACTOR = {
  name: "Bruno Prueba",
  email: "bruno.prueba@hospicare.test",
};

async function requestSingleUpload(
  actorUserId: string,
  interviewId: string,
): Promise<PreparedUpload> {
  const result = await requestAttachmentUploads(
    actorUserId,
    { kind: "admissionInterview", id: interviewId },
    [FICTITIOUS_FILE],
  );
  if (result.status !== "success" || !result.uploads[0]) {
    throw new Error("No se preparó la carga de prueba.");
  }
  return result.uploads[0];
}

async function uploadContent(upload: PreparedUpload): Promise<void> {
  const response = await fetch(upload.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": upload.contentType },
    body: FICTITIOUS_CONTENT,
  });
  if (!response.ok) {
    throw new Error(`El almacenamiento rechazó la carga (${response.status}).`);
  }
}

async function countAttachments(): Promise<number> {
  const result = await getDatabase().execute<{ total: number }>(
    sql`select count(*)::int as total from attachments`,
  );
  return result.rows[0]?.total ?? 0;
}

async function insertSecondActorId(): Promise<string> {
  const result = await getDatabase().execute<{ id: string }>(
    sql`insert into users (id, name, email, email_verified)
        values (gen_random_uuid()::text, ${SECOND_ACTOR.name}, ${SECOND_ACTOR.email}, true)
        returning id`,
  );
  const [user] = result.rows;
  if (!user) {
    throw new Error("No se creó el segundo usuario de prueba.");
  }
  return user.id;
}

describe("adjuntos: carga en entrevistas", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-ADJ-01, RF-ADJ-02, SA-04: registra el archivo subido con quién lo subió y cuándo", async () => {
    const actorUserId = await createActorUserId();
    const interviewId = await insertFictitiousInterviewId();

    const upload = await requestSingleUpload(actorUserId, interviewId);
    await uploadContent(upload);
    const result = await completeAttachmentUpload(actorUserId, upload.uploadId);

    expect(result).toEqual({ status: "success" });
    expect(
      await listAttachmentsOfTarget({
        kind: "admissionInterview",
        id: interviewId,
      }),
    ).toEqual([
      {
        id: expect.any(String),
        fileName: "estudio-ficticio.pdf",
        typeLabel: "PDF",
        sizeLabel: "1 KB",
        uploadedByName: "Ana Prueba",
        uploadedAt: expect.any(Date),
      },
    ]);
  });

  it("RF-ADJ-04: no registra un archivo que no llegó al almacenamiento", async () => {
    const actorUserId = await createActorUserId();
    const interviewId = await insertFictitiousInterviewId();
    const upload = await requestSingleUpload(actorUserId, interviewId);

    const result = await completeAttachmentUpload(actorUserId, upload.uploadId);

    expect(result).toEqual({
      status: "rejected",
      message: "estudio-ficticio.pdf: no llegó el archivo. Volvé a subirlo.",
    });
    expect(await countAttachments()).toBe(0);
  });

  it("RF-ADJ-04: rechaza una entrevista inexistente o anulada antes de aceptar el archivo", async () => {
    const actorUserId = await createActorUserId();
    const annulledInterviewId = await insertFictitiousInterviewId();
    await annulFictitiousInterview(annulledInterviewId);

    await expect(
      requestAttachmentUploads(
        actorUserId,
        { kind: "admissionInterview", id: NONEXISTENT_INTERVIEW_ID },
        [FICTITIOUS_FILE],
      ),
    ).resolves.toEqual({
      status: "rejected",
      message: ATTACHMENT_REJECTION_MESSAGES.interviewNotFound,
    });
    await expect(
      requestAttachmentUploads(
        actorUserId,
        { kind: "admissionInterview", id: annulledInterviewId },
        [FICTITIOUS_FILE],
      ),
    ).resolves.toEqual({
      status: "rejected",
      message: ATTACHMENT_REJECTION_MESSAGES.interviewAnnulled,
    });
  });

  it("CA-14, RN-05: rechaza subir un adjunto si el huésped de la entrevista tiene epicrisis activa", async () => {
    const actorUserId = await createActorUserId();
    const interviewId = await insertFictitiousInterviewId();
    const guestId = await insertFictitiousGuestOfInterview(interviewId);
    await closeGuestWithEpicrisis(guestId);

    await expect(
      requestAttachmentUploads(
        actorUserId,
        { kind: "admissionInterview", id: interviewId },
        [FICTITIOUS_FILE],
      ),
    ).resolves.toEqual({
      status: "rejected",
      message: ATTACHMENT_REJECTION_MESSAGES.interviewClosedByEpicrisis,
    });
  });

  it("CA-14, RN-05: no registra el archivo si la epicrisis se emitió mientras se subía", async () => {
    const actorUserId = await createActorUserId();
    const interviewId = await insertFictitiousInterviewId();
    const guestId = await insertFictitiousGuestOfInterview(interviewId);
    const upload = await requestSingleUpload(actorUserId, interviewId);
    await uploadContent(upload);
    await closeGuestWithEpicrisis(guestId);

    await expect(
      completeAttachmentUpload(actorUserId, upload.uploadId),
    ).resolves.toEqual({
      status: "rejected",
      message: ATTACHMENT_REJECTION_MESSAGES.interviewClosedByEpicrisis,
    });
    expect(await countAttachments()).toBe(0);
  });

  it("SA-04: solo quien pidió la carga puede registrarla, y una sola vez", async () => {
    const actorUserId = await createActorUserId();
    const otherUserId = await insertSecondActorId();
    const interviewId = await insertFictitiousInterviewId();
    const upload = await requestSingleUpload(actorUserId, interviewId);
    await uploadContent(upload);

    await expect(
      completeAttachmentUpload(otherUserId, upload.uploadId),
    ).resolves.toEqual({
      status: "rejected",
      message: ATTACHMENT_REJECTION_MESSAGES.uploadNotFound,
    });
    await completeAttachmentUpload(actorUserId, upload.uploadId);
    await expect(
      completeAttachmentUpload(actorUserId, upload.uploadId),
    ).resolves.toEqual({ status: "success" });
    expect(await countAttachments()).toBe(1);
  });

  it("RF-ADJ-01: rechaza en el servidor más archivos o tipos de los permitidos", async () => {
    await signInAsSuperUser();
    const interviewId = await insertFictitiousInterviewId();

    await expect(
      requestAttachmentUploadsAction(
        { kind: "admissionInterview", id: interviewId },
        Array.from({ length: 5 }, (_, index) => ({
          ...FICTITIOUS_FILE,
          fileName: `estudio-${index}.pdf`,
        })),
      ),
    ).resolves.toEqual({
      status: "rejected",
      message: "Elegiste 5 PDF: se pueden subir hasta 4 por vez.",
    });
    await expect(
      requestAttachmentUploadsAction(
        { kind: "admissionInterview", id: interviewId },
        [{ ...FICTITIOUS_FILE, fileName: "estudio.exe" }],
      ),
    ).resolves.toMatchObject({ status: "rejected" });
    expect(await countAttachments()).toBe(0);
  });

  it("RN-14: sin permiso de subir adjuntos, el servidor rechaza pedir y registrar la carga", async () => {
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
    const actorUserId = await signInAsSuperUser();
    const interviewId = await insertFictitiousInterviewId();
    const upload = await requestSingleUpload(actorUserId, interviewId);
    await restrictSignedInUserTo([
      "admissions.interviews.view",
      "admissions.attachments.view",
    ]);

    await expect(
      requestAttachmentUploadsAction(
        { kind: "admissionInterview", id: interviewId },
        [FICTITIOUS_FILE],
      ),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    await expect(
      completeAttachmentUploadAction(upload.uploadId),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
  });
});
