// @vitest-environment node

import { describe, expect, it } from "vitest";

import type { AdmissionInterviewPrint } from "@/modules/admissions";
import type { DailyEvolutionPrint } from "@/modules/daily-evolutions";
import type { EpicrisisPrint } from "@/modules/epicrises";
import type { EvaluationPrint } from "@/modules/evaluations";
import type { GuestPrint } from "@/modules/guests";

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
  camEvaluation: null,
  physicalEvaluation: null,
  epicrises: [],
  generatedAt: new Date("2026-12-02T17:30:00Z"),
  generatedByName: "Ana Prueba",
};

function buildEpicrisisPrint(isAnnulled: boolean): EpicrisisPrint {
  return {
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

const ANNULLED_EVOLUTION: DailyEvolutionPrint = {
  heading: "12/11/2026 10:00 · Ana Prueba · Medicina",
  text: "Texto ficticio de una evolución.",
  modifiedLine: null,
  annulmentLine:
    "Anulada el 12/11/2026 11:00 por Ana Prueba. Motivo: Se cargó dos veces.",
  clarifications: [],
};

const PHYSICAL_EVALUATION: EvaluationPrint = {
  leadFields: [{ label: "Fecha de la evaluación", value: "12/11/2026" }],
  sections: [{ title: "Dolor", fields: [], notice: "Sin dolor en la ESAS." }],
  recordData: [{ label: "Creada", value: "12/11/2026 10:00 por Ana Prueba" }],
};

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

  it("RF-DOC-03: sigue el orden fijo de las partes", () => {
    const content = buildClinicalFolderPdfContent({
      ...FOLDER,
      interview: INTERVIEW,
    });

    expect(content.parts.map(({ title }) => title)).toEqual([
      "Admisión",
      "Internación",
      "Evolución diaria",
      "CAM",
      "Evaluación física de ingreso",
      "Epicrisis",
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
      dailyEvolutions: [],
      recordData: [],
    });
  });

  it("RF-DOC-03: las partes sin registros siguen presentes y lo indican", () => {
    const [, , dailyEvolutions, camEvaluation, physicalEvaluation, epicrises] =
      buildClinicalFolderPdfContent(FOLDER).parts;

    expect(dailyEvolutions?.notice).toBe("No hay evoluciones registradas.");
    expect(camEvaluation?.notice).toBe("No se registró la evaluación CAM.");
    expect(physicalEvaluation?.notice).toBe(
      "No se registró la evaluación física de ingreso.",
    );
    expect(epicrises?.notice).toBe("No se emitió ninguna epicrisis.");
  });

  it("RF-DOC-03: cada epicrisis se imprime como su documento, en hoja nueva y con su entrada en el índice", async () => {
    const epicrises = [buildEpicrisisPrint(true), buildEpicrisisPrint(false)];
    const folder = { ...FOLDER, epicrises };

    const content = buildClinicalFolderPdfContent(folder);
    const { pdf, pageCount } = await renderClinicalFolderPdf(folder);

    expect(content.parts.map(({ title }) => title)).not.toContain("Epicrisis");
    expect(content.epicrises).toBe(epicrises);
    expect(pageCount).toBe(9);
    expect(countPages(pdf)).toBe(9);
  });

  it("RF-DOC-03, R-12: la evolución diaria incluye las anuladas y cada evaluación sale como la pantalla", () => {
    const [, , dailyEvolutions, camEvaluation, physicalEvaluation] =
      buildClinicalFolderPdfContent({
        ...FOLDER,
        dailyEvolutions: [ANNULLED_EVOLUTION],
        physicalEvaluation: PHYSICAL_EVALUATION,
      }).parts;

    expect(dailyEvolutions?.notice).toBeNull();
    expect(dailyEvolutions?.dailyEvolutions).toEqual([ANNULLED_EVOLUTION]);
    expect(camEvaluation?.notice).toBe("No se registró la evaluación CAM.");
    expect(physicalEvaluation).toMatchObject({
      notice: null,
      leadFields: PHYSICAL_EVALUATION.leadFields,
      sections: PHYSICAL_EVALUATION.sections,
      recordData: PHYSICAL_EVALUATION.recordData,
    });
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

  it("RF-DOC-04: identifica cada hoja con el nombre y el DNI", () => {
    expect(buildClinicalFolderPdfContent(FOLDER).footer).toBe(
      "Carpeta de José María Núñez, DNI 11.222.333",
    );
  });

  it("RF-DOC-03: cada parte empieza en hoja nueva, después de la portada y el índice", async () => {
    const { pdf, pageCount } = await renderClinicalFolderPdf({
      ...FOLDER,
      interview: INTERVIEW,
    });

    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pageCount).toBe(8);
    expect(countPages(pdf)).toBe(8);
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

    expect(pageCount).toBeGreaterThan(8);
    expect(countPages(pdf)).toBe(pageCount);
  });

  it("nombra el archivo con el huésped y la fecha de generación", () => {
    expect(buildClinicalFolderFileName(FOLDER)).toBe(
      "carpeta-nunez-jose-maria-20261202.pdf",
    );
  });
});
