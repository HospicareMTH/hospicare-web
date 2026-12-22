// @vitest-environment node

import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import type { AdmissionInterviewPrint } from "@/modules/admissions";
import type { AnnexPrint } from "@/modules/attachments";
import type { DailyEvolutionPrint } from "@/modules/daily-evolutions";
import type { EpicrisisPrint } from "@/modules/epicrises";
import type {
  EvaluationPrint,
  PhysicalEvaluationPrint,
} from "@/modules/evaluations";
import type { GuestPrint } from "@/modules/guests";
import type { MedicalOrderDocument } from "@/modules/medical-orders";

import {
  buildFictitiousPdf,
  buildFictitiousPng,
  buildProtectedPdf,
  DAMAGED_FILE_BYTES,
} from "../annex-test-files";
import type { ClinicalFolder } from "../service";
import {
  buildClinicalFolderFileName,
  buildClinicalFolderPdfContent,
  renderClinicalFolderPdf,
} from "./folder-pdf";

const CREATED_AT = new Date("2026-11-12T13:00:00Z");

const GUEST: GuestPrint["guest"] = {
  id: "00000000-0000-4000-8000-000000000001",
  clinicalRecordNumber: 42,
  fullName: "José María Núñez",
  firstName: "José María",
  lastName: "Núñez",
  birthDate: "1950-01-01",
  dni: "11222333",
  address: "Calle Ficticia 123",
  healthInsuranceLabel: null,
  healthInsuranceMemberNumber: null,
  hospitalizationDate: "2026-11-12",
  hospitalizationReasonLabels: [],
  otherHospitalizationReason: null,
  uncontrolledSymptomLabels: [],
  origin: "manual",
  admissionInterviewId: null,
  isClosed: false,
  createdAt: CREATED_AT,
  createdByName: "Ana Prueba",
  updatedAt: CREATED_AT,
  updatedByName: "Ana Prueba",
  annulment: null,
};

const GUEST_PRINT: GuestPrint = {
  guest: GUEST,
  sections: [
    {
      title: "Datos personales",
      fields: [{ label: "Nombre", value: "José María" }],
    },
    {
      title: "Internación",
      fields: [{ label: "Origen", value: "Sin entrevista" }],
    },
  ],
  recordData: [{ label: "Creado", value: "12/11/2026 10:00 por Ana Prueba" }],
};

const INTERVIEW: AdmissionInterviewPrint = {
  sections: [
    {
      title: "Huésped",
      fields: [{ label: "Fecha de entrevista", value: "10/11/2026" }],
    },
  ],
  recordData: [{ label: "Creada", value: "10/11/2026 10:00 por Ana Prueba" }],
  annulment: null,
};

const FOLDER: ClinicalFolder = {
  guest: GUEST_PRINT,
  interview: null,
  dailyEvolutions: [],
  medicalOrders: [],
  teamMeetings: [],
  camEvaluation: null,
  physicalEvaluation: null,
  annexes: [],
  excludedAttachmentCount: 0,
  epicrises: [],
  excludedAnnulledEpicrisisCount: 0,
  generatedAt: new Date("2026-12-02T17:30:00Z"),
  generatedByName: "Ana Prueba",
};

function buildEpicrisisPrint(isAnnulled: boolean): EpicrisisPrint {
  return {
    id: isAnnulled
      ? "00000000-0000-4000-8000-000000000021"
      : "00000000-0000-4000-8000-000000000022",
    isAnnulled,
    indexTitle: isAnnulled
      ? "Epicrisis emitida el 20/11/2026 · Anulada"
      : "Epicrisis emitida el 22/11/2026",
    content: {
      title: "Epicrisis de José María Núñez",
      issuedLine: "Documento médico-legal · Emitida el 20/11/2026 11:30",
      isAnnulled,
      patient: [{ label: "Paciente", value: "José María Núñez" }],
      sections: [],
      signatureLines: ["Ana Prueba", "Matrícula MN 12345"],
      recordData: [],
      footer: "Epicrisis de José María Núñez, DNI 11.222.333",
    },
  };
}

function buildMedicalOrder(isAnnulled: boolean): MedicalOrderDocument {
  const registeredAt = new Date("2026-11-13T12:00:00Z");
  return {
    id: "00000000-0000-4000-8000-000000000011",
    guest: {
      firstName: GUEST.firstName,
      lastName: GUEST.lastName,
      fullName: GUEST.fullName,
      clinicalRecordNumber: GUEST.clinicalRecordNumber,
      dni: GUEST.dni,
    },
    signature: "Medicina",
    signerName: "Ana Prueba",
    signerLicenseNumber: "MN 12345",
    text: "GENERALES:\n1. Indicación ficticia.",
    registeredAt,
    updatedAt: registeredAt,
    editableUntil: new Date("2026-11-14T12:00:00Z"),
    annulment: isAnnulled
      ? {
          occurredAt: new Date("2026-11-13T13:00:00Z"),
          responsibleLabel: "Ana Prueba",
          reason: "Se cargó dos veces.",
        }
      : null,
    clarifications: [],
  };
}

const ANNULLED_EVOLUTION: DailyEvolutionPrint = {
  heading: "12/11/2026 10:00 · Ana Prueba · Medicina",
  text: "Texto ficticio de una evolución.",
  modifiedLine: null,
  annulmentLine:
    "Anulada el 12/11/2026 11:00 por Ana Prueba. Motivo: Se cargó dos veces.",
  clarifications: [],
};

const PHYSICAL_EVALUATION: PhysicalEvaluationPrint = {
  evaluationId: "00000000-0000-4000-8000-000000000003",
  leadFields: [{ label: "Fecha de la evaluación", value: "12/11/2026" }],
  sections: [
    {
      title: "Escala de síntomas (ESAS)",
      fields: [{ label: "Dolor", value: "0 (Nada)" }],
    },
    {
      title: "Evaluación de ingreso de enfermería",
      fields: [],
      subsections: [
        { title: "Dolor", fields: [], notice: "Sin dolor en la ESAS." },
        {
          title: "Otros",
          fields: [
            {
              label: "Plan de cuidados",
              value: "Plan ficticio.",
              isWide: true,
            },
          ],
        },
      ],
    },
  ],
  recordData: [{ label: "Creada", value: "12/11/2026 10:00 por Ana Prueba" }],
  summaryFields: [
    { label: "ECOG", value: "ECOG 2" },
    { label: "Dolor", value: "0 (Nada)" },
  ],
};

const CAM_EVALUATION: EvaluationPrint = {
  leadFields: [{ label: "Resultado", value: "Sin delirium probable" }],
  sections: [],
  recordData: [{ label: "Creada", value: "12/11/2026 10:00 por Ana Prueba" }],
  summaryFields: [
    { label: "Fecha de la evaluación", value: "12/11/2026" },
    { label: "Resultado", value: "Sin delirium probable" },
  ],
};

function buildAnnex(
  fileName: string,
  kind: AnnexPrint["kind"],
  bytes: Uint8Array | null,
): AnnexPrint {
  return {
    id: `00000000-0000-4000-8000-${String(fileName.length).padStart(12, "0")}`,
    fileName,
    caption: `${fileName} · Entrevista de admisión · Subido el 12/11/2026 por Ana Prueba`,
    selectionLabel: `${fileName} · Entrevista de admisión · Subido el 12/11/2026`,
    kind,
    readFile: async () => {
      if (!bytes) {
        throw new Error("Archivo ficticio no disponible.");
      }
      return bytes;
    },
  };
}

function countPages(pdf: Buffer): number {
  return pdf.toString("latin1").match(/\/Type \/Page\b(?!s)/g)?.length ?? 0;
}

describe("RF-DOC-03: carpeta completa del huésped", () => {
  it("RF-DOC-03: la portada muestra el número de historia clínica, el estado y quién la generó", () => {
    const content = buildClinicalFolderPdfContent(FOLDER);

    expect(content.cover.fields).toEqual([
      { label: "Huésped", value: "José María Núñez", isWide: true },
      { label: "DNI", value: "11.222.333" },
      { label: "Número de historia clínica", value: "42" },
      { label: "Fecha de internación", value: "12/11/2026" },
      { label: "Estado", value: "Vigente" },
    ]);
    expect(content.cover.generatedLine).toBe(
      "Generada el 02/12/2026 14:30 por Ana Prueba",
    );
    expect(content.cover.isGuestAnnulled).toBe(false);
  });

  it("RF-DOC-03: sigue el orden fijo de las partes", async () => {
    const folder = { ...FOLDER, interview: INTERVIEW };

    const content = buildClinicalFolderPdfContent(folder);
    const { indexEntries } = await renderClinicalFolderPdf(folder);

    expect(indexEntries).toEqual([
      { title: "Admisión", pageNumber: 3 },
      { title: "Internación", pageNumber: 4 },
      { title: "Evaluaciones", pageNumber: 5 },
      { title: "Evaluación CAM", pageNumber: 5, isNested: true },
      { title: "Evaluación física de ingreso", pageNumber: 5, isNested: true },
      { title: "Evolución diaria", pageNumber: 6 },
      { title: "Indicaciones", pageNumber: 7 },
      { title: "Reunión de equipo", pageNumber: 8 },
      { title: "Anexos", pageNumber: 9 },
      { title: "Epicrisis", pageNumber: 10 },
    ]);
    expect(content.parts[0]?.sections).toBe(INTERVIEW.sections);
    expect(content.parts[1]?.sections).toBe(GUEST_PRINT.sections);
    expect(content.parts[1]?.recordData).toBe(GUEST_PRINT.recordData);
  });

  it("RF-DOC-03: sin entrevista, Admisión lo indica", () => {
    const [admission] = buildClinicalFolderPdfContent(FOLDER).parts;

    expect(admission).toEqual({
      title: "Admisión",
      bandText: null,
      notice: "Este huésped se registró sin entrevista de admisión.",
      leadFields: [],
      sections: [],
      evaluations: [],
      clinicalNotes: [],
      recordData: [],
      closingSections: [],
    });
  });

  it("RF-DOC-03: las partes sin registros siguen presentes y lo indican", () => {
    const content = buildClinicalFolderPdfContent(FOLDER);
    const [, , evaluations, dailyEvolutions] = content.parts;

    expect(evaluations?.title).toBe("Evaluaciones");
    expect(evaluations?.evaluations).toEqual([
      {
        title: "Evaluación CAM",
        notice: "No se registró la evaluación CAM.",
        leadFields: [],
        sections: [],
        recordData: [],
      },
      {
        title: "Evaluación física de ingreso",
        notice: "No se registró la evaluación física de ingreso.",
        leadFields: [],
        sections: [],
        recordData: [],
      },
    ]);
    expect(dailyEvolutions?.notice).toBe("No hay evoluciones registradas.");
    expect(content.medicalOrdersNotice?.notice).toBe(
      "No se registró ninguna indicación.",
    );
    expect(content.teamMeetings.notice).toBe(
      "No hay reuniones de equipo registradas.",
    );
    expect(content.epicrisesNotice?.notice).toBe(
      "No se emitió ninguna epicrisis.",
    );
  });

  it("RF-DOC-03: Internación empieza con el número de historia clínica y termina con el resumen de ingreso", () => {
    const [, hospitalization] = buildClinicalFolderPdfContent({
      ...FOLDER,
      camEvaluation: CAM_EVALUATION,
      physicalEvaluation: PHYSICAL_EVALUATION,
    }).parts;

    expect(hospitalization?.leadFields).toEqual([
      { label: "Número de historia clínica", value: "42" },
    ]);
    expect(hospitalization?.closingSections).toEqual([
      {
        title: "Resumen de ingreso",
        fields: [],
        subsections: [
          {
            title: "Evaluación física de ingreso",
            fields: PHYSICAL_EVALUATION.summaryFields,
            notice: null,
          },
          {
            title: "Evaluación CAM",
            fields: CAM_EVALUATION.summaryFields,
            notice: null,
          },
        ],
      },
    ]);
  });

  it("RF-DOC-03: si falta una evaluación, el resumen de ingreso lo indica", () => {
    const [, hospitalization] = buildClinicalFolderPdfContent(FOLDER).parts;

    expect(hospitalization?.closingSections[0]?.subsections).toEqual([
      {
        title: "Evaluación física de ingreso",
        fields: [],
        notice: "No se registró la evaluación física de ingreso.",
      },
      {
        title: "Evaluación CAM",
        fields: [],
        notice: "No se registró la evaluación CAM.",
      },
    ]);
  });

  it("RF-DOC-03: cada epicrisis se imprime como su documento, en hoja nueva y con su entrada en el índice", async () => {
    const epicrises = [buildEpicrisisPrint(true), buildEpicrisisPrint(false)];
    const folder = { ...FOLDER, epicrises };

    const content = buildClinicalFolderPdfContent(folder);
    const { pdf, pageCount, indexEntries } =
      await renderClinicalFolderPdf(folder);

    expect(content.epicrisesNotice).toBeNull();
    expect(indexEntries.slice(-2)).toEqual([
      { title: "Epicrisis emitida el 20/11/2026 · Anulada", pageNumber: 10 },
      { title: "Epicrisis emitida el 22/11/2026", pageNumber: 11 },
    ]);
    expect(pageCount).toBe(11);
    expect(countPages(pdf)).toBe(11);
  });

  it("RF-DOC-03, R-12: la evolución diaria incluye las anuladas y cada evaluación sale como la pantalla, una debajo de la otra", () => {
    const [, , evaluations, dailyEvolutions] = buildClinicalFolderPdfContent({
      ...FOLDER,
      dailyEvolutions: [ANNULLED_EVOLUTION],
      camEvaluation: CAM_EVALUATION,
      physicalEvaluation: PHYSICAL_EVALUATION,
    }).parts;

    expect(dailyEvolutions?.notice).toBeNull();
    expect(dailyEvolutions?.clinicalNotes).toEqual([ANNULLED_EVOLUTION]);
    expect(evaluations?.evaluations).toEqual([
      {
        title: "Evaluación CAM",
        notice: null,
        leadFields: CAM_EVALUATION.leadFields,
        sections: CAM_EVALUATION.sections,
        recordData: CAM_EVALUATION.recordData,
      },
      {
        title: "Evaluación física de ingreso",
        notice: null,
        leadFields: PHYSICAL_EVALUATION.leadFields,
        sections: PHYSICAL_EVALUATION.sections,
        recordData: PHYSICAL_EVALUATION.recordData,
      },
    ]);
  });

  it("RF-DOC-03: una evaluación que no entra en la hoja sigue en la siguiente, con su entrada en el índice", async () => {
    const longCamEvaluation: EvaluationPrint = {
      ...CAM_EVALUATION,
      leadFields: Array.from({ length: 40 }, (_, position) => ({
        label: `Dato ficticio ${position}`,
        value: "Valor ficticio de una línea.",
        isWide: true,
      })),
    };

    const { indexEntries, pageCount, pdf } = await renderClinicalFolderPdf({
      ...FOLDER,
      camEvaluation: longCamEvaluation,
      physicalEvaluation: PHYSICAL_EVALUATION,
    });

    expect(indexEntries.slice(2, 5)).toEqual([
      { title: "Evaluaciones", pageNumber: 5 },
      { title: "Evaluación CAM", pageNumber: 5, isNested: true },
      { title: "Evaluación física de ingreso", pageNumber: 6, isNested: true },
    ]);
    expect(countPages(pdf)).toBe(pageCount);
  });

  it("RF-DOC-03, R-21: una entrevista anulada se imprime marcada como anulada", () => {
    const [admission] = buildClinicalFolderPdfContent({
      ...FOLDER,
      interview: {
        ...INTERVIEW,
        annulment: {
          annulledAt: new Date("2026-11-15T13:00:00Z"),
          annulledByName: "Ana Prueba",
          reason: "Se cargó dos veces.",
        },
      },
    }).parts;

    expect(admission?.bandText).toBe("ENTREVISTA ANULADA");
    expect(admission?.notice).toBeNull();
    expect(admission?.sections).toBe(INTERVIEW.sections);
  });

  it("RF-DOC-02, RF-DOC-03: un huésped anulado o con epicrisis activa muestra su estado en la portada", () => {
    const annulled = buildClinicalFolderPdfContent({
      ...FOLDER,
      guest: {
        ...GUEST_PRINT,
        guest: {
          ...GUEST,
          annulment: {
            annulledAt: new Date("2026-11-16T13:00:00Z"),
            annulledByName: "Ana Prueba",
            reason: "Se cargó dos veces.",
          },
        },
      },
    });
    const closed = buildClinicalFolderPdfContent({
      ...FOLDER,
      guest: { ...GUEST_PRINT, guest: { ...GUEST, isClosed: true } },
    });

    expect(annulled.cover.isGuestAnnulled).toBe(true);
    expect(annulled.cover.fields).toContainEqual({
      label: "Estado",
      value: "Anulado",
    });
    expect(closed.cover.fields).toContainEqual({
      label: "Estado",
      value: "Con epicrisis activa",
    });
  });

  it("RF-DOC-04: identifica cada hoja con el nombre, el número de historia clínica y el DNI", () => {
    expect(buildClinicalFolderPdfContent(FOLDER).footer).toBe(
      "Carpeta de José María Núñez · Historia clínica N.° 42 · DNI 11.222.333",
    );
  });

  it("RF-DOC-03: cada parte empieza en hoja nueva, después de la portada y el índice", async () => {
    const { pdf, pageCount } = await renderClinicalFolderPdf({
      ...FOLDER,
      interview: INTERVIEW,
    });

    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pageCount).toBe(10);
    expect(countPages(pdf)).toBe(10);
  });

  it("RF-DOC-03, RF-IND-08: cada indicación sale con su formato en hoja nueva, también las anuladas, con una sola entrada en el índice", async () => {
    const medicalOrders = [buildMedicalOrder(true), buildMedicalOrder(false)];
    const folder = { ...FOLDER, medicalOrders };

    const content = buildClinicalFolderPdfContent(folder);
    const { pdf, pageCount, indexEntries } =
      await renderClinicalFolderPdf(folder);

    expect(content.medicalOrdersNotice).toBeNull();
    expect(content.medicalOrders.map(({ isAnnulled }) => isAnnulled)).toEqual([
      true,
      false,
    ]);
    expect(indexEntries.slice(6, 9)).toEqual([
      { title: "Indicaciones", pageNumber: 7 },
      { title: "Reunión de equipo", pageNumber: 9 },
      { title: "Anexos", pageNumber: 10 },
    ]);
    expect(pageCount).toBe(11);
    expect(countPages(pdf)).toBe(11);
  });

  it("RF-DOC-03, RF-REU-06: las reuniones de equipo van en su parte, después de Indicaciones, con las anuladas marcadas", async () => {
    const annulledMeeting = {
      heading:
        "Reunión del 10/11/2026 · Registrada el 13/11/2026 09:00 · Ana Prueba · Medicina",
      text: "Se acordó reforzar el acompañamiento.",
      modifiedLine: null,
      annulmentLine:
        "Anulada el 13/11/2026 09:30 por Ana Prueba. Motivo: Cargada en el huésped equivocado",
      clarifications: [],
    };
    const folder = { ...FOLDER, teamMeetings: [annulledMeeting] };

    const content = buildClinicalFolderPdfContent(folder);
    const { indexEntries } = await renderClinicalFolderPdf(folder);

    expect(content.teamMeetings.notice).toBeNull();
    expect(content.teamMeetings.clinicalNotes).toEqual([annulledMeeting]);
    expect(indexEntries.slice(6, 9).map(({ title }) => title)).toEqual([
      "Indicaciones",
      "Reunión de equipo",
      "Anexos",
    ]);
  });

  it("CS-06: una evolución diaria larga sigue en hojas nuevas de la misma parte", async () => {
    const evolutions = Array.from({ length: 30 }, () => ({
      ...ANNULLED_EVOLUTION,
      text: "Texto ficticio de una evolución larga. ".repeat(50),
      clarifications: [
        { heading: "Nota aclaratoria · 12/11/2026 12:00", text: "Nota." },
      ],
    }));

    const { pdf, pageCount } = await renderClinicalFolderPdf({
      ...FOLDER,
      dailyEvolutions: evolutions,
    });

    expect(pageCount).toBeGreaterThan(10);
    expect(countPages(pdf)).toBe(pageCount);
  });

  it("RF-DOC-05, CA-17: incluye los adjuntos en orden y lo no imprimible figura en el índice con su motivo", async () => {
    const annexes = [
      buildAnnex(
        "estudio.pdf",
        "pdf",
        await buildFictitiousPdf({ pageCount: 2 }),
      ),
      buildAnnex("foto.png", "image", buildFictitiousPng(40, 30)),
      buildAnnex("informe.docx", "word", null),
      buildAnnex("planilla.xlsx", "excel", null),
      buildAnnex("protegido.pdf", "pdf", await buildProtectedPdf()),
      buildAnnex("dañado.pdf", "pdf", DAMAGED_FILE_BYTES),
      buildAnnex("dañada.jpg", "image", DAMAGED_FILE_BYTES),
      buildAnnex("faltante.pdf", "pdf", null),
    ];

    const result = await renderClinicalFolderPdf({ ...FOLDER, annexes });
    const finalPdf = await PDFDocument.load(result.pdf, {
      updateMetadata: false,
    });

    expect(result.indexEntries.slice(8)).toEqual([
      { title: "Anexos", pageNumber: 9 },
      { title: "estudio.pdf", pageNumber: 9, isNested: true },
      { title: "foto.png", pageNumber: 11, isNested: true },
      {
        title: "informe.docx · No se imprime: es un archivo de Word",
        pageNumber: null,
        isNested: true,
      },
      {
        title: "planilla.xlsx · No se imprime: es un archivo de Excel",
        pageNumber: null,
        isNested: true,
      },
      {
        title: "protegido.pdf · No se imprime: es un PDF protegido",
        pageNumber: null,
        isNested: true,
      },
      {
        title: "dañado.pdf · No se imprime: el PDF está dañado",
        pageNumber: null,
        isNested: true,
      },
      {
        title: "dañada.jpg · No se imprime: la imagen está dañada",
        pageNumber: null,
        isNested: true,
      },
      {
        title: "faltante.pdf · No se imprime: el archivo no está disponible",
        pageNumber: null,
        isNested: true,
      },
      { title: "Epicrisis", pageNumber: 12 },
    ]);
    expect(result.includedAttachmentCount).toBe(2);
    expect(result.unprintableAttachmentCount).toBe(6);
    expect(result.pageCount).toBe(12);
    expect(finalPdf.getPageCount()).toBe(12);
  });

  it("RNF-07: al intercalar los PDF adjuntos, el documento sigue sin nombrar la librería", async () => {
    const annexes = [
      buildAnnex(
        "estudio.pdf",
        "pdf",
        await buildFictitiousPdf({ pageCount: 1 }),
      ),
    ];

    const { pdf } = await renderClinicalFolderPdf({ ...FOLDER, annexes });
    const finalPdf = await PDFDocument.load(pdf, { updateMetadata: false });

    expect(finalPdf.getProducer()).toBe("Hospice Madre Teresa");
    expect(finalPdf.getCreator()).toBe("Hospice Madre Teresa");
  });

  it("RF-DOC-05: sin adjuntos imprimibles, Anexos lo indica en una hoja propia", async () => {
    const { indexEntries, pageCount } = await renderClinicalFolderPdf({
      ...FOLDER,
      annexes: [buildAnnex("informe.docx", "word", null)],
    });

    expect(indexEntries.slice(8, 10)).toEqual([
      { title: "Anexos", pageNumber: 9 },
      {
        title: "informe.docx · No se imprime: es un archivo de Word",
        pageNumber: null,
        isNested: true,
      },
    ]);
    expect(pageCount).toBe(10);
  });

  it("RF-DOC-02, RF-DOC-03: si se excluyeron epicrisis anuladas, Epicrisis y el índice dicen cuántas", async () => {
    const folder = {
      ...FOLDER,
      epicrises: [buildEpicrisisPrint(false)],
      excludedAnnulledEpicrisisCount: 2,
    };

    const content = buildClinicalFolderPdfContent(folder);
    const { indexEntries, pageCount } = await renderClinicalFolderPdf(folder);

    expect(content.epicrisesNotice?.notice).toBe(
      "No se incluyeron 2 epicrisis anuladas en esta impresión.",
    );
    expect(indexEntries.slice(-3)).toEqual([
      { title: "Epicrisis", pageNumber: 10 },
      {
        title: "No se incluyeron 2 epicrisis anuladas en esta impresión.",
        pageNumber: null,
        isNested: true,
      },
      { title: "Epicrisis emitida el 22/11/2026", pageNumber: 11 },
    ]);
    expect(pageCount).toBe(11);
  });

  it("RF-DOC-02, RF-DOC-03: sin epicrisis por imprimir, Epicrisis dice cuántas anuladas quedaron afuera", () => {
    const content = buildClinicalFolderPdfContent({
      ...FOLDER,
      excludedAnnulledEpicrisisCount: 1,
    });

    expect(content.epicrisesNotice?.notice).toBe(
      "No se incluyó 1 epicrisis anulada en esta impresión.",
    );
  });

  it("RF-DOC-02, RF-DOC-03: si se excluyeron algunos adjuntos, Anexos abre con cuántos y sigue con los elegidos", async () => {
    const { indexEntries, pageCount } = await renderClinicalFolderPdf({
      ...FOLDER,
      annexes: [buildAnnex("foto.png", "image", buildFictitiousPng(40, 30))],
      excludedAttachmentCount: 1,
    });

    expect(indexEntries.slice(8)).toEqual([
      { title: "Anexos", pageNumber: 9 },
      {
        title: "No se incluyó 1 adjunto en esta impresión.",
        pageNumber: null,
        isNested: true,
      },
      { title: "foto.png", pageNumber: 10, isNested: true },
      { title: "Epicrisis", pageNumber: 11 },
    ]);
    expect(pageCount).toBe(11);
  });

  it("RF-DOC-02, RF-DOC-03: si se excluyeron todos los adjuntos, Anexos lo indica en su hoja", async () => {
    const folder = { ...FOLDER, excludedAttachmentCount: 3 };

    const content = buildClinicalFolderPdfContent(folder);
    const { indexEntries, pageCount } = await renderClinicalFolderPdf(folder);

    expect(content.annexesExclusionNotice).toBe(
      "Los adjuntos no se incluyeron en esta impresión.",
    );
    expect(indexEntries.slice(8, 10)).toEqual([
      { title: "Anexos", pageNumber: 9 },
      {
        title: "Los adjuntos no se incluyeron en esta impresión.",
        pageNumber: null,
        isNested: true,
      },
    ]);
    expect(pageCount).toBe(10);
  });

  it("nombra el archivo con el huésped y la fecha de generación", () => {
    expect(buildClinicalFolderFileName(FOLDER)).toBe(
      "carpeta-nunez-jose-maria-20261202.pdf",
    );
  });
});
