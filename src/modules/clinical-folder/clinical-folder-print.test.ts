// @vitest-environment node

import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getCurrentUser } from "@/modules/access";
import { recordDocumentAccess } from "@/modules/audit";
import { findGuestPrint } from "@/modules/guests";
import { getDatabase } from "@/platform/database/client";
import { resetTestDatabase } from "@/platform/database/test-database";
import {
  FORBIDDEN_DIGEST,
  restrictSignedInUserTo,
  signInAsSuperUser,
} from "@/testing/action-session";
import {
  closeGuestWithEpicrisis,
  insertAnnulledEpicrisis,
} from "@/testing/epicrisis-closure";

import { loadFolderPrintOptionsAction } from "./actions";
import { buildFictitiousPdf } from "./annex-test-files";
import {
  buildClinicalFolderPdfContent,
  renderClinicalFolderPdf,
} from "./pdf/folder-pdf";
import { handleClinicalFolderPdfRequest } from "./pdf-route";
import {
  countRecentFolderPrints,
  listFolderPrintOptions,
  loadClinicalFolder,
} from "./service";
import {
  insertFictitiousAttachment,
  insertFictitiousGuestId,
  insertFictitiousInterviewId,
  insertFictitiousPhysicalEvaluationId,
  storeFictitiousFile,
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
const UNKNOWN_GUEST_ID = "00000000-0000-4000-8000-000000000099";
const ANNULMENT_REASON = "Se cargó dos veces por error.";
const PDF_CONTENT_TYPE = "application/pdf";
const WORD_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function buildRequest(guestId: string, query = ""): Request {
  return new Request(`http://localhost/huespedes/${guestId}/carpeta${query}`, {
    headers: {
      "cf-connecting-ip": CLIENT_IP,
      "user-agent": "Navegador de prueba",
    },
  });
}

type PrintEntry = {
  action: string;
  operation: string;
  resource: string;
  actor_user_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
  details: unknown;
};

async function listPrintEntries(guestId: string): Promise<PrintEntry[]> {
  const result = await getDatabase().execute<PrintEntry>(
    sql`select action, operation, resource, actor_user_id, ip_address,
               user_agent, details
        from audit_log
        where resource_id = ${guestId} and action = 'guest.folder_printed'
        order by id`,
  );
  return result.rows;
}

describe("carpeta completa: impresión", () => {
  beforeEach(async () => {
    await resetTestDatabase();
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  });

  it("RF-DOC-02, RF-DOC-06, RNF-06, R-10: entrega la carpeta sin caché y registra quién la imprimió y cuántas páginas tiene", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();

    const response = await handleClinicalFolderPdfRequest(
      buildRequest(guestId),
      guestId,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(response.headers.get("content-disposition")).toMatch(
      /^inline; filename="carpeta-nunez-jose-maria-\d{8}\.pdf"$/,
    );
    const body = Buffer.from(await response.arrayBuffer());
    expect(body.subarray(0, 5).toString()).toBe("%PDF-");
    await expect(listPrintEntries(guestId)).resolves.toEqual([
      {
        action: "guest.folder_printed",
        operation: "access",
        resource: "guest",
        actor_user_id: actorUserId,
        ip_address: CLIENT_IP,
        user_agent: "Navegador de prueba",
        details: {
          pageCount: 10,
          includedAttachmentCount: 0,
          unprintableAttachmentCount: 0,
          excludedAttachmentCount: 0,
          excludedAnnulledEpicrisisCount: 0,
        },
      },
    ]);
  });

  it("RF-DOC-03, R-21: reúne la entrevista vinculada, aunque esté anulada, con los rótulos de la pantalla", async () => {
    const actorUserId = await signInAsSuperUser();
    const interviewId = await insertFictitiousInterviewId({
      annulledByUserId: actorUserId,
      reason: ANNULMENT_REASON,
    });
    const guestId = await insertFictitiousGuestId({
      admissionInterviewId: interviewId,
    });
    const guest = await findGuestPrint(guestId);
    if (!guest) {
      throw new Error("No se encontró el huésped de prueba.");
    }
    const { name, access } = await getCurrentUser();

    const folder = await loadClinicalFolder(access, guest, name);
    const [admission, hospitalization] =
      buildClinicalFolderPdfContent(folder).parts;

    expect(admission?.bandText).toBe("ENTREVISTA ANULADA");
    expect(admission?.sections.map(({ title }) => title)).toEqual([
      "Huésped",
      "Entrevistado y red de cuidado",
      "Condición clínica",
    ]);
    expect(admission?.recordData.at(-1)).toMatchObject({
      label: "Anulada",
      value: expect.stringContaining(`Motivo: ${ANNULMENT_REASON}`),
    });
    expect(hospitalization?.sections.map(({ title }) => title)).toEqual([
      "Datos personales",
      "Internación",
    ]);
    expect(hospitalization?.sections[1]?.fields).toContainEqual({
      label: "Origen",
      value: "Admisión",
    });
  });

  it("RF-DOC-03: reúne todas las epicrisis, también las anuladas, de la más antigua a la más reciente", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await insertAnnulledEpicrisis(guestId, actorUserId);
    await closeGuestWithEpicrisis(guestId);
    const guest = await findGuestPrint(guestId);
    if (!guest) {
      throw new Error("No se encontró el huésped de prueba.");
    }
    const { name, access } = await getCurrentUser();

    const folder = await loadClinicalFolder(access, guest, name);
    const response = await handleClinicalFolderPdfRequest(
      buildRequest(guestId),
      guestId,
    );

    expect(folder.epicrises.map(({ indexTitle }) => indexTitle)).toEqual([
      expect.stringMatching(
        /^Epicrisis emitida el \d{2}\/\d{2}\/\d{4} · Anulada$/,
      ),
      expect.stringMatching(/^Epicrisis emitida el \d{2}\/\d{2}\/\d{4}$/),
    ]);
    expect(folder.epicrises.map(({ content }) => content.isAnnulled)).toEqual([
      true,
      false,
    ]);
    expect(response.status).toBe(200);
    await expect(listPrintEntries(guestId)).resolves.toMatchObject([
      { details: { pageCount: 11 } },
    ]);
  });

  it("RF-DOC-02, RF-DOC-03: reúne todas las indicaciones, también las anuladas, de la más antigua a la más reciente", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await getDatabase().execute(
      sql`insert into medical_orders (
            guest_id, signature, signer_name, text, created_at, editable_until, updated_at
          ) values
            (${guestId}, 'Medicina', 'Ana Prueba', 'Indicación ficticia más reciente.',
             '2026-11-21T12:00:00Z', '2026-11-22T12:00:00Z', '2026-11-21T12:00:00Z'),
            (${guestId}, 'Medicina', 'Ana Prueba', 'Indicación ficticia más antigua.',
             '2026-11-20T12:00:00Z', '2026-11-21T12:00:00Z', '2026-11-20T12:00:00Z')`,
    );
    await getDatabase().execute(
      sql`update medical_orders
          set annulled_at = now(), annulment_reason = ${ANNULMENT_REASON}
          where text = 'Indicación ficticia más antigua.'`,
    );
    await restrictSignedInUserTo([
      "guests.records.view",
      "guests.folders.print",
    ]);
    const guest = await findGuestPrint(guestId);
    if (!guest) {
      throw new Error("No se encontró el huésped de prueba.");
    }
    const { name, access } = await getCurrentUser();

    const folder = await loadClinicalFolder(access, guest, name);
    const response = await handleClinicalFolderPdfRequest(
      buildRequest(guestId),
      guestId,
    );

    expect(
      folder.medicalOrders.map(({ text, annulment }) => ({
        text,
        reason: annulment?.reason ?? null,
      })),
    ).toEqual([
      { text: "Indicación ficticia más antigua.", reason: ANNULMENT_REASON },
      { text: "Indicación ficticia más reciente.", reason: null },
    ]);
    expect(response.status).toBe(200);
    await expect(listPrintEntries(guestId)).resolves.toMatchObject([
      { details: { pageCount: 11 } },
    ]);
  });

  it("RF-DOC-05, RF-DOC-06, CA-17: incluye los adjuntos vigentes en orden y registra cuántos entraron y cuántos no", async () => {
    await signInAsSuperUser();
    const interviewId = await insertFictitiousInterviewId();
    const guestId = await insertFictitiousGuestId({
      admissionInterviewId: interviewId,
    });
    const evaluationId = await insertFictitiousPhysicalEvaluationId(guestId);
    const onePagePdf = await buildFictitiousPdf({ pageCount: 1 });
    const interview = { admissionInterviewId: interviewId };
    await insertFictitiousAttachment({
      target: { physicalEvaluationId: evaluationId },
      fileName: "evaluacion.pdf",
      contentType: PDF_CONTENT_TYPE,
      sizeBytes: onePagePdf.byteLength,
      objectKey: await storeFictitiousFile(onePagePdf, PDF_CONTENT_TYPE),
      minutesAgo: 60,
    });
    await insertFictitiousAttachment({
      target: interview,
      fileName: "informe.docx",
      contentType: WORD_CONTENT_TYPE,
      sizeBytes: 2048,
      minutesAgo: 30,
    });
    await insertFictitiousAttachment({
      target: interview,
      fileName: "estudio.pdf",
      contentType: PDF_CONTENT_TYPE,
      sizeBytes: onePagePdf.byteLength,
      objectKey: await storeFictitiousFile(onePagePdf, PDF_CONTENT_TYPE),
      minutesAgo: 20,
    });
    await insertFictitiousAttachment({
      target: interview,
      fileName: "eliminado.pdf",
      contentType: PDF_CONTENT_TYPE,
      sizeBytes: 2048,
      minutesAgo: 15,
      isRemoved: true,
    });
    await insertFictitiousAttachment({
      target: interview,
      fileName: "faltante.pdf",
      contentType: PDF_CONTENT_TYPE,
      sizeBytes: 2048,
      minutesAgo: 10,
    });
    const guest = await findGuestPrint(guestId);
    if (!guest) {
      throw new Error("No se encontró el huésped de prueba.");
    }
    const { name, access } = await getCurrentUser();

    const folder = await loadClinicalFolder(access, guest, name);
    const { indexEntries, pageCount } = await renderClinicalFolderPdf(folder);
    const response = await handleClinicalFolderPdfRequest(
      buildRequest(guestId),
      guestId,
    );

    expect(folder.annexes.map(({ fileName }) => fileName)).toEqual([
      "informe.docx",
      "estudio.pdf",
      "faltante.pdf",
      "evaluacion.pdf",
    ]);
    expect(folder.annexes[0]?.caption).toMatch(
      /^informe\.docx · Entrevista de admisión · Subido el \d{2}\/\d{2}\/\d{4} por una persona que ya no tiene cuenta$/,
    );
    expect(indexEntries).toContainEqual({
      title: "informe.docx · No se imprime: es un archivo de Word",
      pageNumber: null,
      isNested: true,
    });
    expect(indexEntries).toContainEqual({
      title: "faltante.pdf · No se imprime: el archivo no está disponible",
      pageNumber: null,
      isNested: true,
    });
    expect(response.status).toBe(200);
    await expect(listPrintEntries(guestId)).resolves.toMatchObject([
      {
        details: {
          pageCount,
          includedAttachmentCount: 2,
          unprintableAttachmentCount: 2,
        },
      },
    ]);
  });

  it("RF-DOC-02, RF-DOC-05: ofrece las epicrisis anuladas y los adjuntos vigentes, con el motivo de los que no se imprimen", async () => {
    const actorUserId = await signInAsSuperUser();
    const interviewId = await insertFictitiousInterviewId();
    const guestId = await insertFictitiousGuestId({
      admissionInterviewId: interviewId,
    });
    await insertAnnulledEpicrisis(guestId, actorUserId);
    await closeGuestWithEpicrisis(guestId);
    const interview = { admissionInterviewId: interviewId };
    await insertFictitiousAttachment({
      target: interview,
      fileName: "informe.docx",
      contentType: WORD_CONTENT_TYPE,
      sizeBytes: 2048,
      minutesAgo: 30,
    });
    await insertFictitiousAttachment({
      target: interview,
      fileName: "estudio.pdf",
      contentType: PDF_CONTENT_TYPE,
      sizeBytes: 2048,
      minutesAgo: 20,
    });
    await insertFictitiousAttachment({
      target: interview,
      fileName: "eliminado.pdf",
      contentType: PDF_CONTENT_TYPE,
      sizeBytes: 2048,
      minutesAgo: 10,
      isRemoved: true,
    });
    const guest = await findGuestPrint(guestId);
    if (!guest) {
      throw new Error("No se encontró el huésped de prueba.");
    }

    const options = await listFolderPrintOptions(guest);

    expect(options.annulledEpicrises).toEqual([
      {
        id: expect.any(String),
        label: expect.stringMatching(
          /^Emitida el \d{2}\/\d{2}\/\d{4} · Anulada el \d{2}\/\d{2}\/\d{4}$/,
        ),
        unprintableReason: null,
      },
    ]);
    expect(options.attachments).toEqual([
      {
        id: expect.any(String),
        label: expect.stringMatching(
          /^informe\.docx · Entrevista de admisión · Subido el \d{2}\/\d{2}\/\d{4}$/,
        ),
        unprintableReason: "No se imprime: es un archivo de Word",
      },
      {
        id: expect.any(String),
        label: expect.stringMatching(/^estudio\.pdf · /),
        unprintableReason: null,
      },
    ]);
  });

  it("RF-DOC-02, RF-DOC-03, RF-DOC-06: imprime solo lo elegido, indica cuánto quedó afuera y lo registra", async () => {
    const actorUserId = await signInAsSuperUser();
    const interviewId = await insertFictitiousInterviewId();
    const guestId = await insertFictitiousGuestId({
      admissionInterviewId: interviewId,
    });
    await insertAnnulledEpicrisis(guestId, actorUserId);
    await insertAnnulledEpicrisis(guestId, actorUserId);
    await closeGuestWithEpicrisis(guestId);
    for (const fileName of ["informe.docx", "planilla.docx"]) {
      await insertFictitiousAttachment({
        target: { admissionInterviewId: interviewId },
        fileName,
        contentType: WORD_CONTENT_TYPE,
        sizeBytes: 2048,
      });
    }
    const guest = await findGuestPrint(guestId);
    if (!guest) {
      throw new Error("No se encontró el huésped de prueba.");
    }
    const { name, access } = await getCurrentUser();
    const options = await listFolderPrintOptions(guest);
    const chosenEpicrisisId = options.annulledEpicrises[0]?.id ?? "";

    const folder = await loadClinicalFolder(access, guest, name, {
      annulledEpicrisisIds: [chosenEpicrisisId],
      attachmentIds: [],
    });
    const content = buildClinicalFolderPdfContent(folder);
    const { indexEntries } = await renderClinicalFolderPdf(folder);
    const response = await handleClinicalFolderPdfRequest(
      buildRequest(
        guestId,
        `?epicrisis-anuladas=${chosenEpicrisisId}&adjuntos=`,
      ),
      guestId,
    );

    expect(folder.epicrises.map(({ isAnnulled }) => isAnnulled)).toEqual([
      true,
      false,
    ]);
    expect(folder.epicrises[0]?.id).toBe(chosenEpicrisisId);
    expect(folder.excludedAnnulledEpicrisisCount).toBe(1);
    expect(folder.annexes).toEqual([]);
    expect(folder.excludedAttachmentCount).toBe(2);
    expect(content.epicrisesExclusionNotice).toBe(
      "No se incluyó 1 epicrisis anulada en esta impresión.",
    );
    expect(content.annexesExclusionNotice).toBe(
      "Los adjuntos no se incluyeron en esta impresión.",
    );
    expect(indexEntries).toContainEqual({
      title: "Los adjuntos no se incluyeron en esta impresión.",
      pageNumber: null,
      isNested: true,
    });
    expect(response.status).toBe(200);
    await expect(listPrintEntries(guestId)).resolves.toMatchObject([
      {
        details: {
          includedAttachmentCount: 0,
          excludedAttachmentCount: 2,
          excludedAnnulledEpicrisisCount: 1,
        },
      },
    ]);
  });

  it("RF-DOC-02: un identificador que no es del huésped no suma nada a la carpeta", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await insertAnnulledEpicrisis(guestId, actorUserId);
    const guest = await findGuestPrint(guestId);
    if (!guest) {
      throw new Error("No se encontró el huésped de prueba.");
    }
    const { name, access } = await getCurrentUser();

    const folder = await loadClinicalFolder(access, guest, name, {
      annulledEpicrisisIds: [UNKNOWN_GUEST_ID],
      attachmentIds: null,
    });

    expect(folder.epicrises).toEqual([]);
    expect(folder.excludedAnnulledEpicrisisCount).toBe(1);
  });

  it("RF-DOC-02: las opciones para elegir piden los mismos permisos que la carpeta", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();

    await expect(loadFolderPrintOptionsAction(guestId)).resolves.toEqual({
      status: "success",
      options: { annulledEpicrises: [], attachments: [] },
    });
    await expect(
      loadFolderPrintOptionsAction(UNKNOWN_GUEST_ID),
    ).resolves.toEqual({
      status: "rejected",
      message:
        "No encontramos este huésped. Volvé a Internaciones y buscalo de nuevo.",
    });

    await restrictSignedInUserTo(["guests.records.view"]);
    await expect(loadFolderPrintOptionsAction(guestId)).rejects.toMatchObject({
      digest: FORBIDDEN_DIGEST,
    });
  });

  it("RF-DAS-02, 7.2: cuenta cada carpeta impresa en los últimos 7 días, también las reimpresiones", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    await getDatabase().execute(
      sql`insert into audit_log (
            action, operation, resource, resource_id, status, occurred_at
          ) values (
            'guest.folder_printed', 'access', 'guest', ${guestId}, 'success',
            now() - interval '8 days'
          )`,
    );

    await handleClinicalFolderPdfRequest(buildRequest(guestId), guestId);
    await handleClinicalFolderPdfRequest(buildRequest(guestId), guestId);

    await expect(countRecentFolderPrints()).resolves.toBe(2);
  });

  it("RF-DOC-02, 8.2: la carpeta de un huésped anulado también se imprime, con su anulación en Internación", async () => {
    const actorUserId = await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId({
      annulment: { annulledByUserId: actorUserId, reason: ANNULMENT_REASON },
    });

    const response = await handleClinicalFolderPdfRequest(
      buildRequest(guestId),
      guestId,
    );
    const guest = await findGuestPrint(guestId);

    expect(response.status).toBe(200);
    await expect(listPrintEntries(guestId)).resolves.toHaveLength(1);
    expect(guest?.recordData.at(-1)).toMatchObject({
      label: "Anulado",
      value: expect.stringContaining(`Motivo: ${ANNULMENT_REASON}`),
    });
  });

  it("RF-DOC-02: alcanza con ver huéspedes e imprimir carpetas, sin los permisos de ver de cada parte", async () => {
    await signInAsSuperUser();
    const interviewId = await insertFictitiousInterviewId();
    const guestId = await insertFictitiousGuestId({
      admissionInterviewId: interviewId,
    });
    await restrictSignedInUserTo([
      "guests.records.view",
      "guests.folders.print",
    ]);

    const response = await handleClinicalFolderPdfRequest(
      buildRequest(guestId),
      guestId,
    );

    expect(response.status).toBe(200);
    await expect(listPrintEntries(guestId)).resolves.toHaveLength(1);
  });

  it("si el huésped no existe, avisa sin registrar una impresión", async () => {
    await signInAsSuperUser();

    const response = await handleClinicalFolderPdfRequest(
      buildRequest(UNKNOWN_GUEST_ID),
      UNKNOWN_GUEST_ID,
    );

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    await expect(response.text()).resolves.toBe(
      "No encontramos este huésped. Volvé a Internaciones y buscalo de nuevo.",
    );
    await expect(listPrintEntries(UNKNOWN_GUEST_ID)).resolves.toEqual([]);
  });

  it("RF-DOC-06, R-10: si no se puede registrar la impresión, no entrega la carpeta", async () => {
    await signInAsSuperUser();
    const guestId = await insertFictitiousGuestId();
    vi.mocked(recordDocumentAccess).mockRejectedValueOnce(
      new Error("Falla simulada del registro de actividad."),
    );
    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);

    const response = await handleClinicalFolderPdfRequest(
      buildRequest(guestId),
      guestId,
    );

    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).toBe(
      "text/plain; charset=utf-8",
    );
    await expect(response.text()).resolves.toBe(
      "No pudimos preparar la carpeta. Volvé a intentarlo.",
    );
  });

  it.each([
    ["sin permiso de imprimir carpetas", ["guests.records.view"]],
    ["sin permiso de ver huéspedes", ["guests.folders.print"]],
  ])(
    "RN-14, CA-03: %s, el servidor rechaza la carpeta",
    async (_case, permissions) => {
      await signInAsSuperUser();
      const guestId = await insertFictitiousGuestId();
      await restrictSignedInUserTo(permissions);

      await expect(
        handleClinicalFolderPdfRequest(buildRequest(guestId), guestId),
      ).rejects.toMatchObject({ digest: FORBIDDEN_DIGEST });
      await expect(listPrintEntries(guestId)).resolves.toEqual([]);
    },
  );
});
