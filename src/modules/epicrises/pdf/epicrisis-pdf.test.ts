// @vitest-environment node

import { describe, expect, it } from "vitest";

import type { EpicrisisView } from "../service";
import {
  buildEpicrisisPdfContent,
  buildEpicrisisPdfFileName,
  renderEpicrisisPdf,
} from "./epicrisis-pdf";

const ISSUED_AT = new Date("2026-11-20T14:30:00Z");

const EPICRISIS: EpicrisisView = {
  id: "00000000-0000-4000-8000-000000000001",
  guestId: "00000000-0000-4000-8000-000000000002",
  guestClinicalRecordNumber: 31,
  guestFirstName: "Persona",
  guestLastName: "Ficticia",
  guestDni: "11222333",
  guestBirthDate: "1950-01-01",
  guestAge: 76,
  reason: "discharge",
  deathPlace: null,
  deathPlaceDetail: null,
  careStartDate: "2026-11-12",
  careEndDate: "2026-11-20",
  followUpDays: 8,
  diagnosisAwareness: "aware",
  healthInsuranceOptionId: null,
  healthInsuranceLabel: null,
  oncologicalDisease: "Cáncer de pulmón",
  metastasis: null,
  nonOncologicalDisease: null,
  hasLostFollowUp: false,
  hasConsultation: false,
  specialist: null,
  hasMultifamilyMeetings: false,
  hasFamilyMeeting: false,
  coordinator: null,
  hasSpiritualAssistance: false,
  spiritualAssistant: null,
  hasPsychologicalAssistance: false,
  psychologicalAssistant: null,
  hasOpioidTreatment: false,
  opioidType: null,
  opioidDemo: null,
  opioidRoute: null,
  hasMedicalEmergency: false,
  hasHomeNursing: false,
  hasFamilyCare: false,
  hasPermanentNursing: false,
  permanentNursingTime: null,
  hasOxygen: false,
  hasSecretionAspiration: false,
  hasOrthopedicBed: false,
  hasAirMattress: false,
  hydrationRoute: "oral",
  hasSedation: false,
  sedationReasonOtherDetail: null,
  comment: null,
  issuerName: "Ana Prueba",
  issuerLicenseNumber: "MN 12345",
  createdByUserId: "usuario-de-prueba",
  createdAt: ISSUED_AT,
  updatedAt: ISSUED_AT,
  editableUntil: new Date("2026-11-21T14:30:00Z"),
  status: "editable",
  sedation: { medicationLabels: [], reasonLabels: [] },
  lastUpdate: null,
  annulment: null,
};

function countPages(pdf: Buffer): number {
  return pdf.toString("latin1").match(/\/Type \/Page\b(?!s)/g)?.length ?? 0;
}

function labelsOf(fields: { label: string }[]): string[] {
  return fields.map(({ label }) => label);
}

describe("RF-DOC-01: PDF de la epicrisis", () => {
  it("CA-15: con motivo Alta no imprime el lugar de fallecimiento; con Fallecimiento sí", () => {
    expect(labelsOf(buildEpicrisisPdfContent(EPICRISIS).patient)).not.toContain(
      "Lugar de fallecimiento",
    );

    const death = buildEpicrisisPdfContent({
      ...EPICRISIS,
      reason: "death",
      deathPlace: "hospice",
    });

    expect(death.patient).toContainEqual({
      label: "Lugar de fallecimiento",
      value: "Hospice",
    });
  });

  it("muestra el estado, los datos del paciente y las 4 secciones con los rótulos de la pantalla", () => {
    const content = buildEpicrisisPdfContent(EPICRISIS);

    expect(content.issuedLine).toBe(
      "Documento médico-legal · Emitida el 20/11/2026 11:30 · Editable",
    );
    expect(content.patient[0]).toEqual({
      label: "Paciente",
      value: "Persona Ficticia",
      isWide: true,
    });
    expect(content.sections.map(({ title }) => title)).toEqual([
      "Diagnóstico y seguimiento",
      "Familia y acompañamiento",
      "Tratamiento y soporte domiciliario",
      "Sedación y comentario",
    ]);
    expect(content.footer).toBe(
      "Epicrisis de Persona Ficticia · Historia clínica N.° 31 · DNI 11.222.333",
    );
    expect(content.isAnnulled).toBe(false);
  });

  it("firma con el nombre de quien la emitió y su matrícula; sin matrícula deja la línea en blanco", () => {
    expect(buildEpicrisisPdfContent(EPICRISIS).signatureLines).toEqual([
      "Ana Prueba",
      "Matrícula MN 12345",
    ]);
    expect(
      buildEpicrisisPdfContent({ ...EPICRISIS, issuerLicenseNumber: null })
        .signatureLines,
    ).toEqual(["Ana Prueba", "Matrícula: ______________________"]);
  });

  it("una epicrisis anulada lo muestra y registra quién la anuló y por qué", () => {
    const content = buildEpicrisisPdfContent({
      ...EPICRISIS,
      status: "annulled",
      annulment: {
        occurredAt: new Date("2026-11-20T16:00:00Z"),
        actorName: "Ana Prueba",
        reason: "Se emitió para otra persona.",
      },
    });

    expect(content.isAnnulled).toBe(true);
    expect(content.issuedLine).toContain("· Anulada");
    expect(content.recordData).toContainEqual({
      label: "Anulada",
      value:
        "20/11/2026 13:00 por Ana Prueba. Motivo: Se emitió para otra persona.",
      isWide: true,
    });
  });

  it("los datos de registro no incluyen correos ni identificadores internos", () => {
    const { recordData } = buildEpicrisisPdfContent({
      ...EPICRISIS,
      lastUpdate: {
        occurredAt: new Date("2026-11-20T15:00:00Z"),
        actorName: null,
      },
    });

    expect(recordData).toEqual([
      { label: "Emitida", value: "20/11/2026 11:30 por Ana Prueba" },
      {
        label: "Límite para modificarla o anularla",
        value: "21/11/2026 11:30",
      },
      {
        label: "Última modificación",
        value: "20/11/2026 12:00 por una persona que ya no tiene cuenta",
      },
    ]);
    expect(JSON.stringify(recordData)).not.toContain(EPICRISIS.id);
  });

  it("entra en una hoja A4 y sigue en otra cuando el texto lo requiere", async () => {
    const single = await renderEpicrisisPdf(EPICRISIS);
    const long = await renderEpicrisisPdf({
      ...EPICRISIS,
      comment: "Texto ficticio de una evolución larga. ".repeat(120),
    });

    expect(single.subarray(0, 5).toString()).toBe("%PDF-");
    expect(countPages(single)).toBe(1);
    expect(countPages(long)).toBe(2);
  });

  it("nombra el archivo con el apellido, el nombre y la fecha de emisión", () => {
    expect(
      buildEpicrisisPdfFileName({
        ...EPICRISIS,
        guestFirstName: "José María",
        guestLastName: "Núñez",
      }),
    ).toBe("epicrisis-nunez-jose-maria-20261120.pdf");
  });
});
