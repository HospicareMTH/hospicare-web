// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GUEST_REJECTION_MESSAGES } from "@/modules/guests";
import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";
import { closeGuestWithEpicrisis } from "@/testing/epicrisis-closure";

import {
  removeAttachmentAction,
  requestAttachmentUploadsAction,
} from "./actions";
import { handleAttachmentOpenRequest } from "./open-route";
import type { AttachmentFile, AttachmentTarget } from "./schemas";
import {
  completeAttachmentUpload,
  listAttachmentsOfTarget,
  type PreparedUpload,
  removeAttachment,
  requestAttachmentUploads,
} from "./service";
import { attachments } from "./tables";
import {
  annulFictitiousGuest,
  buildFictitiousAttachment,
  createActorUserId,
  insertFictitiousGuestWithPhysicalEvaluation,
} from "./test-fixtures";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const FICTITIOUS_CONTENT = new Blob(["%PDF-1.7 estudio ficticio"]);
const FICTITIOUS_FILE: AttachmentFile = {
  fileName: "laboratorio.pdf",
  contentType: "application/pdf",
  sizeBytes: FICTITIOUS_CONTENT.size,
};
const INTERVIEW_ONLY_PERMISSIONS = [
  "guests.records.view",
  "guests.physical_evaluations.view",
  "admissions.attachments.view",
  "admissions.attachments.create",
  "admissions.attachments.delete",
];

function toTarget(evaluationId: string): AttachmentTarget {
  return { kind: "physicalEvaluation", id: evaluationId };
}

async function requestSingleUpload(
  actorUserId: string,
  evaluationId: string,
): Promise<PreparedUpload> {
  const result = await requestAttachmentUploads(
    actorUserId,
    toTarget(evaluationId),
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

async function insertEvaluationAttachment(
  evaluationId: string,
): Promise<string> {
  const [attachment] = await getDatabase()
    .insert(attachments)
    .values(buildFictitiousAttachment({ physicalEvaluationId: evaluationId }))
    .returning({ id: attachments.id });
  if (!attachment) {
    throw new Error("No se creó el adjunto de prueba.");
  }
  return attachment.id;
}

async function countActiveAttachments(): Promise<number> {
  const result = await getDatabase().execute<{ total: number }>(
    sql`select count(*)::int as total from attachments where removed_at is null`,
  );
  return result.rows[0]?.total ?? 0;
}

describe("adjuntos: evaluación física de ingreso", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-ADJ-01, RF-FIS-02: sube y registra un adjunto de la evaluación física", async () => {
    const actorUserId = await createActorUserId();
    const { evaluationId } =
      await insertFictitiousGuestWithPhysicalEvaluation();

    const upload = await requestSingleUpload(actorUserId, evaluationId);
    await uploadContent(upload);

    await expect(
      completeAttachmentUpload(actorUserId, upload.uploadId),
    ).resolves.toEqual({ status: "success" });
    expect(await listAttachmentsOfTarget(toTarget(evaluationId))).toEqual([
      expect.objectContaining({
        fileName: "laboratorio.pdf",
        uploadedByName: "Ana Prueba",
      }),
    ]);
  });

  it("CA-14, RN-05: con epicrisis activa no se suben ni se eliminan adjuntos de la evaluación física", async () => {
    const actorUserId = await createActorUserId();
    const { guestId, evaluationId } =
      await insertFictitiousGuestWithPhysicalEvaluation();
    const attachmentId = await insertEvaluationAttachment(evaluationId);
    await closeGuestWithEpicrisis(guestId);
    const closedRejection = {
      status: "rejected",
      message: GUEST_REJECTION_MESSAGES.closedByEpicrisis,
    };

    await expect(
      requestAttachmentUploads(actorUserId, toTarget(evaluationId), [
        FICTITIOUS_FILE,
      ]),
    ).resolves.toEqual(closedRejection);
    await expect(removeAttachment(actorUserId, attachmentId)).resolves.toEqual(
      closedRejection,
    );
    expect(await countActiveAttachments()).toBe(1);
  });

  it("RF-ADJ-04: rechaza los adjuntos de la evaluación física de un huésped anulado", async () => {
    const actorUserId = await createActorUserId();
    const { guestId, evaluationId } =
      await insertFictitiousGuestWithPhysicalEvaluation();
    await annulFictitiousGuest(guestId);

    await expect(
      requestAttachmentUploads(actorUserId, toTarget(evaluationId), [
        FICTITIOUS_FILE,
      ]),
    ).resolves.toEqual({
      status: "rejected",
      message: GUEST_REJECTION_MESSAGES.annulled,
    });
  });

  it("RF-ADJ-03: elimina un adjunto de la evaluación física", async () => {
    const actorUserId = await createActorUserId();
    const { evaluationId } =
      await insertFictitiousGuestWithPhysicalEvaluation();
    const attachmentId = await insertEvaluationAttachment(evaluationId);

    await expect(removeAttachment(actorUserId, attachmentId)).resolves.toEqual({
      status: "success",
    });
    expect(await listAttachmentsOfTarget(toTarget(evaluationId))).toEqual([]);
  });

  it("RN-14: los permisos de adjuntos de entrevistas no alcanzan para la evaluación física", async () => {
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
    await signInAsSuperUser();
    const { evaluationId } =
      await insertFictitiousGuestWithPhysicalEvaluation();
    const attachmentId = await insertEvaluationAttachment(evaluationId);
    await restrictSignedInUserTo(INTERVIEW_ONLY_PERMISSIONS);

    await expect(
      requestAttachmentUploadsAction(toTarget(evaluationId), [FICTITIOUS_FILE]),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    await expect(removeAttachmentAction(attachmentId)).rejects.toMatchObject({
      digest: FORBIDDEN_DIGEST,
    });
    await expect(
      handleAttachmentOpenRequest(
        new Request(`http://localhost/adjuntos/${attachmentId}`),
        attachmentId,
      ),
    ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
    expect(await countActiveAttachments()).toBe(1);
  });
});
