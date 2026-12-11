// @vitest-environment node

import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDatabase, runInTransactionAs } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";

import { findAttachmentTargetKinds } from "./service";
import { attachments, attachmentUploads } from "./tables";
import {
  buildFictitiousAttachment,
  createActorUserId,
  insertFictitiousInterviewId,
  insertFictitiousPhysicalEvaluationId,
} from "./test-fixtures";

const CHECK_VIOLATION = { cause: { code: "23514" } };
const UNIQUE_VIOLATION = { cause: { code: "23505" } };
const FOREIGN_KEY_VIOLATION = { cause: { code: "23503" } };
const PERMISSION_DENIED = { cause: { code: "42501" } };

const BYTES_PER_MEGABYTE = 1024 * 1024;
const UPLOAD_EXPIRATION_MILLISECONDS = 10 * 60 * 1000;
const NONEXISTENT_RECORD_ID = "00000000-0000-4000-8000-000000000000";

type AuditEntry = {
  action: string;
  operation: string;
  resource: string;
  actor_user_id: string | null;
  previous_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
};

async function listAuditEntries(resourceId: string): Promise<AuditEntry[]> {
  const result = await getDatabase().execute<AuditEntry>(
    sql`select action, operation, resource, actor_user_id, previous_value, new_value
        from audit_log
        where resource_id = ${resourceId}
        order by id`,
  );
  return result.rows;
}

async function insertInterviewAttachment(
  overrides: Parameters<typeof buildFictitiousAttachment>[0] = {},
): Promise<string> {
  const admissionInterviewId = await insertFictitiousInterviewId();
  const [attachment] = await getDatabase()
    .insert(attachments)
    .values(buildFictitiousAttachment({ admissionInterviewId, ...overrides }))
    .returning({ id: attachments.id });
  if (!attachment) {
    throw new Error("No se creó el adjunto de prueba.");
  }
  return attachment.id;
}

function buildFictitiousUpload(admissionInterviewId: string) {
  return {
    ...buildFictitiousAttachment({ admissionInterviewId }),
    expiresAt: new Date(Date.now() + UPLOAD_EXPIRATION_MILLISECONDS),
  };
}

describe("adjuntos: base", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RF-ADJ-01: un adjunto pertenece a una entrevista o a una evaluación física de ingreso", async () => {
    const admissionInterviewId = await insertFictitiousInterviewId();
    const physicalEvaluationId = await insertFictitiousPhysicalEvaluationId();

    await expect(
      getDatabase()
        .insert(attachments)
        .values([
          buildFictitiousAttachment({ admissionInterviewId }),
          buildFictitiousAttachment({ physicalEvaluationId }),
        ]),
    ).resolves.toBeDefined();
    await expect(
      getDatabase().insert(attachments).values(buildFictitiousAttachment()),
    ).rejects.toMatchObject(CHECK_VIOLATION);
    await expect(
      getDatabase().insert(attachments).values(
        buildFictitiousAttachment({
          admissionInterviewId,
          physicalEvaluationId,
        }),
      ),
    ).rejects.toMatchObject(CHECK_VIOLATION);
  });

  it("RF-ADJ-04: rechaza un adjunto de un registro inexistente", async () => {
    await expect(
      getDatabase()
        .insert(attachments)
        .values(
          buildFictitiousAttachment({
            admissionInterviewId: NONEXISTENT_RECORD_ID,
          }),
        ),
    ).rejects.toMatchObject(FOREIGN_KEY_VIOLATION);
  });

  it("RF-ADJ-01: acepta solo PDF, JPG, PNG, Word y Excel", async () => {
    await expect(
      insertInterviewAttachment({ contentType: "image/png" }),
    ).resolves.toEqual(expect.any(String));
    await expect(
      getDatabase().execute(
        sql`insert into attachments (object_key, file_name, content_type, size_bytes, admission_interview_id)
            values ('clave-html', 'pagina.html', 'text/html', 10, ${await insertFictitiousInterviewId()})`,
      ),
    ).rejects.toMatchObject(CHECK_VIOLATION);
  });

  it("RF-ADJ-01: limita las imágenes a 8 MB y el resto a 16 MB", async () => {
    await expect(
      insertInterviewAttachment({
        contentType: "application/pdf",
        sizeBytes: 16 * BYTES_PER_MEGABYTE,
      }),
    ).resolves.toEqual(expect.any(String));
    await expect(
      insertInterviewAttachment({
        contentType: "image/jpeg",
        sizeBytes: 8 * BYTES_PER_MEGABYTE + 1,
      }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
    await expect(
      insertInterviewAttachment({
        contentType: "application/pdf",
        sizeBytes: 16 * BYTES_PER_MEGABYTE + 1,
      }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
    await expect(
      insertInterviewAttachment({ sizeBytes: 0 }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
  });

  it("RF-ADJ-02: guarda el nombre sin carpeta y de hasta 255 caracteres", async () => {
    await expect(
      insertInterviewAttachment({ fileName: `${"a".repeat(251)}.pdf` }),
    ).resolves.toEqual(expect.any(String));
    await expect(
      insertInterviewAttachment({ fileName: `${"a".repeat(252)}.pdf` }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
    await expect(
      insertInterviewAttachment({ fileName: "carpeta/estudio.pdf" }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
    await expect(
      insertInterviewAttachment({ fileName: "carpeta\\estudio.pdf" }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
  });

  it("SA-04: cada objeto se registra una sola vez", async () => {
    await insertInterviewAttachment({ objectKey: "clave-repetida" });

    await expect(
      insertInterviewAttachment({ objectKey: "clave-repetida" }),
    ).rejects.toMatchObject(UNIQUE_VIOLATION);
  });

  it("RF-ADJ-03, SA-02: la aplicación no puede borrar ni cambiar un adjunto, solo eliminarlo", async () => {
    const attachmentId = await insertInterviewAttachment();

    await expect(
      getDatabase().delete(attachments).where(eq(attachments.id, attachmentId)),
    ).rejects.toMatchObject(PERMISSION_DENIED);
    await expect(
      getDatabase()
        .update(attachments)
        .set({ fileName: "otro-nombre.pdf" })
        .where(eq(attachments.id, attachmentId)),
    ).rejects.toMatchObject(PERMISSION_DENIED);
    await expect(
      getDatabase()
        .update(attachments)
        .set({ removedAt: attachments.uploadedAt })
        .where(eq(attachments.id, attachmentId)),
    ).resolves.toBeDefined();
  });

  it("RN-20: registra la subida y la eliminación con responsable y valores anterior y nuevo", async () => {
    const actorUserId = await createActorUserId();
    const admissionInterviewId = await insertFictitiousInterviewId();

    const [uploaded] = await runInTransactionAs(actorUserId, (transaction) =>
      transaction
        .insert(attachments)
        .values(
          buildFictitiousAttachment({
            admissionInterviewId,
            uploadedByUserId: actorUserId,
          }),
        )
        .returning({ id: attachments.id }),
    );
    if (!uploaded) {
      throw new Error("No se creó el adjunto de prueba.");
    }
    await runInTransactionAs(actorUserId, (transaction) =>
      transaction
        .update(attachments)
        .set({
          removedAt: attachments.uploadedAt,
          removedByUserId: actorUserId,
        })
        .where(eq(attachments.id, uploaded.id)),
    );

    const [uploadEntry, removalEntry] = await listAuditEntries(uploaded.id);
    expect(uploadEntry).toMatchObject({
      action: "attachment.uploaded",
      operation: "create",
      resource: "attachment",
      actor_user_id: actorUserId,
      previous_value: null,
      new_value: {
        admission_interview_id: admissionInterviewId,
        file_name: "estudio-ficticio.pdf",
        removed_at: null,
      },
    });
    expect(removalEntry).toMatchObject({
      action: "attachment.removed",
      operation: "delete",
      actor_user_id: actorUserId,
      previous_value: { removed_at: null },
      new_value: { removed_by_user_id: actorUserId },
    });
  });

  it("RN-20: las cargas pendientes no son datos clínicos y no se registran", async () => {
    const admissionInterviewId = await insertFictitiousInterviewId();

    const [upload] = await getDatabase()
      .insert(attachmentUploads)
      .values(buildFictitiousUpload(admissionInterviewId))
      .returning({ id: attachmentUploads.id });
    if (!upload) {
      throw new Error("No se creó la carga de prueba.");
    }

    expect(await listAuditEntries(upload.id)).toEqual([]);
  });

  it("SA-04: una carga pendiente solo se marca completada y nunca se borra", async () => {
    const admissionInterviewId = await insertFictitiousInterviewId();
    const [upload] = await getDatabase()
      .insert(attachmentUploads)
      .values(buildFictitiousUpload(admissionInterviewId))
      .returning({ id: attachmentUploads.id });
    if (!upload) {
      throw new Error("No se creó la carga de prueba.");
    }

    await expect(
      getDatabase()
        .update(attachmentUploads)
        .set({ completedAt: attachmentUploads.requestedAt })
        .where(eq(attachmentUploads.id, upload.id)),
    ).resolves.toBeDefined();
    await expect(
      getDatabase()
        .update(attachmentUploads)
        .set({ sizeBytes: 1 })
        .where(eq(attachmentUploads.id, upload.id)),
    ).rejects.toMatchObject(PERMISSION_DENIED);
    await expect(
      getDatabase()
        .delete(attachmentUploads)
        .where(eq(attachmentUploads.id, upload.id)),
    ).rejects.toMatchObject(PERMISSION_DENIED);
  });
});

describe("adjuntos: destino para el registro de actividad", () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it("RNF-27: devuelve a qué registro pertenece cada adjunto, también los eliminados", async () => {
    const actorUserId = await createActorUserId();
    const interviewAttachmentId = await insertInterviewAttachment();
    await runInTransactionAs(actorUserId, (transaction) =>
      transaction
        .update(attachments)
        .set({
          removedAt: attachments.uploadedAt,
          removedByUserId: actorUserId,
        })
        .where(eq(attachments.id, interviewAttachmentId)),
    );
    const physicalEvaluationId = await insertFictitiousPhysicalEvaluationId();
    const [evaluationAttachment] = await getDatabase()
      .insert(attachments)
      .values(buildFictitiousAttachment({ physicalEvaluationId }))
      .returning({ id: attachments.id });

    const targetKinds = await findAttachmentTargetKinds([
      interviewAttachmentId,
      evaluationAttachment?.id ?? "",
      NONEXISTENT_RECORD_ID,
      "identificador-ajeno",
    ]);

    expect(Object.fromEntries(targetKinds)).toEqual({
      [interviewAttachmentId]: "admissionInterview",
      [evaluationAttachment?.id ?? ""]: "physicalEvaluation",
    });
  });

  it("RNF-27: sin identificadores no consulta nada", async () => {
    expect(await findAttachmentTargetKinds([])).toEqual(new Map());
  });
});
