// @vitest-environment node

import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";
import { closeGuestWithEpicrisis } from "@/testing/epicrisis-closure";

import { removeAttachmentAction } from "./actions";
import {
  ATTACHMENT_REJECTION_MESSAGES,
  listAttachmentsOfTarget,
  removeAttachment,
} from "./service";
import { attachments } from "./tables";
import {
  annulFictitiousInterview,
  buildFictitiousAttachment,
  createActorUserId,
  insertFictitiousGuestOfInterview,
  insertFictitiousInterviewId,
} from "./test-fixtures";

vi.mock("next/headers", async () => {
  const session = await import("@/testing/action-session");
  return { headers: async () => session.testRequestHeaders.current };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const UNKNOWN_ATTACHMENT_ID = "00000000-0000-4000-8000-000000000099";

type RemovalState = {
  removed_at: string | null;
  removed_by_user_id: string | null;
};

async function insertInterviewAttachment(interviewId: string): Promise<string> {
  const [attachment] = await getDatabase()
    .insert(attachments)
    .values(buildFictitiousAttachment({ admissionInterviewId: interviewId }))
    .returning({ id: attachments.id });
  if (!attachment) {
    throw new Error("No se creó el adjunto de prueba.");
  }
  return attachment.id;
}

async function readRemoval(attachmentId: string): Promise<RemovalState> {
  const result = await getDatabase().execute<RemovalState>(
    sql`select removed_at, removed_by_user_id from attachments where id = ${attachmentId}`,
  );
  const [state] = result.rows;
  if (!state) {
    throw new Error("No existe el adjunto de prueba.");
  }
  return state;
}

async function listRemovalEntries(attachmentId: string) {
  const result = await getDatabase().execute<{ action: string }>(
    sql`select action from audit_log
        where resource_id = ${attachmentId} and action = 'attachment.removed'`,
  );
  return result.rows;
}

describe("adjuntos: eliminación", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-ADJ-03, SA-02: desvincula el adjunto con quién y cuándo, sin borrarlo, y lo registra", async () => {
    const actorUserId = await createActorUserId();
    const interviewId = await insertFictitiousInterviewId();
    const attachmentId = await insertInterviewAttachment(interviewId);

    await expect(removeAttachment(actorUserId, attachmentId)).resolves.toEqual({
      status: "success",
    });

    expect(await readRemoval(attachmentId)).toEqual({
      removed_at: expect.any(String),
      removed_by_user_id: actorUserId,
    });
    expect(
      await listAttachmentsOfTarget({
        kind: "admissionInterview",
        id: interviewId,
      }),
    ).toEqual([]);
    expect(await listRemovalEntries(attachmentId)).toEqual([
      { action: "attachment.removed" },
    ]);
  });

  it("RF-ADJ-03: rechaza un adjunto ya eliminado o inexistente", async () => {
    const actorUserId = await createActorUserId();
    const attachmentId = await insertInterviewAttachment(
      await insertFictitiousInterviewId(),
    );
    await removeAttachment(actorUserId, attachmentId);

    await expect(removeAttachment(actorUserId, attachmentId)).resolves.toEqual({
      status: "rejected",
      message: ATTACHMENT_REJECTION_MESSAGES.alreadyRemoved,
    });
    await expect(
      removeAttachment(actorUserId, UNKNOWN_ATTACHMENT_ID),
    ).resolves.toEqual({
      status: "rejected",
      message: ATTACHMENT_REJECTION_MESSAGES.attachmentNotFound,
    });
    expect(await listRemovalEntries(attachmentId)).toHaveLength(1);
  });

  it("RF-ADJ-04: no elimina adjuntos de una entrevista anulada", async () => {
    const actorUserId = await createActorUserId();
    const interviewId = await insertFictitiousInterviewId();
    const attachmentId = await insertInterviewAttachment(interviewId);
    await annulFictitiousInterview(interviewId);

    await expect(removeAttachment(actorUserId, attachmentId)).resolves.toEqual({
      status: "rejected",
      message: ATTACHMENT_REJECTION_MESSAGES.interviewAnnulled,
    });
    expect((await readRemoval(attachmentId)).removed_at).toBeNull();
  });

  it("CA-14, RN-05: no elimina adjuntos si el huésped de la entrevista tiene epicrisis activa", async () => {
    const actorUserId = await createActorUserId();
    const interviewId = await insertFictitiousInterviewId();
    const attachmentId = await insertInterviewAttachment(interviewId);
    await closeGuestWithEpicrisis(
      await insertFictitiousGuestOfInterview(interviewId),
    );

    await expect(removeAttachment(actorUserId, attachmentId)).resolves.toEqual({
      status: "rejected",
      message: ATTACHMENT_REJECTION_MESSAGES.interviewClosedByEpicrisis,
    });
    expect((await readRemoval(attachmentId)).removed_at).toBeNull();
  });

  it("RN-14: sin permiso de eliminar adjuntos, el servidor rechaza la eliminación", async () => {
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
    await signInAsSuperUser();
    const attachmentId = await insertInterviewAttachment(
      await insertFictitiousInterviewId(),
    );
    await restrictSignedInUserTo([
      "admissions.interviews.view",
      "admissions.attachments.view",
      "admissions.attachments.create",
    ]);

    await expect(removeAttachmentAction(attachmentId)).rejects.toMatchObject({
      digest: FORBIDDEN_DIGEST,
    });
    expect((await readRemoval(attachmentId)).removed_at).toBeNull();
  });

  it("RF-ADJ-03: con permiso, la acción elimina el adjunto", async () => {
    const actorUserId = await signInAsSuperUser();
    const attachmentId = await insertInterviewAttachment(
      await insertFictitiousInterviewId(),
    );

    await expect(removeAttachmentAction(attachmentId)).resolves.toEqual({
      status: "success",
    });
    await expect(
      getDatabase()
        .select({ removedByUserId: attachments.removedByUserId })
        .from(attachments)
        .where(eq(attachments.id, attachmentId)),
    ).resolves.toEqual([{ removedByUserId: actorUserId }]);
  });
});
