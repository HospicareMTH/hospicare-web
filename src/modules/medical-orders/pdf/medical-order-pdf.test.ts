// @vitest-environment node

import { describe, expect, it } from "vitest";

import type { MedicalOrderDocument } from "../service";
import {
  buildMedicalOrderPdfContent,
  buildMedicalOrderPdfFileName,
  renderMedicalOrderPdf,
} from "./medical-order-pdf";

const REGISTERED_AT = new Date("2026-11-20T12:30:00Z");

const MEDICAL_ORDER: MedicalOrderDocument = {
  id: "00000000-0000-4000-8000-000000000001",
  guest: {
    firstName: "José María",
    lastName: "Núñez",
    fullName: "José María Núñez",
    clinicalRecordNumber: 42,
    dni: "11222333",
  },
  signature: "Medicina paliativa",
  signerName: "Ana Prueba",
  signerLicenseNumber: "MN 12345",
  text: "GENERALES:\n1. Indicación ficticia.",
  registeredAt: REGISTERED_AT,
  updatedAt: REGISTERED_AT,
  editableUntil: new Date("2026-11-21T12:30:00Z"),
  annulment: null,
  clarifications: [],
};

function countPages(pdf: Buffer): number {
  return pdf.toString("latin1").match(/\/Type \/Page\b(?!s)/g)?.length ?? 0;
}

describe("RF-DOC-07: PDF de una indicación", () => {
  it("RF-DOC-07: muestra al huésped, su historia clínica, su DNI y la fecha y hora de registro", () => {
    const content = buildMedicalOrderPdfContent(MEDICAL_ORDER);

    expect(content.title).toBe("Indicaciones médicas de José María Núñez");
    expect(content.registeredLine).toBe(
      "Documento médico-legal · Registrada el 20/11/2026 09:30",
    );
    expect(content.guestFields).toEqual([
      { label: "Huésped", value: "José María Núñez", isWide: true },
      { label: "Número de historia clínica", value: "42" },
      { label: "DNI", value: "11.222.333" },
      { label: "Fecha y hora de registro", value: "20/11/2026 09:30" },
    ]);
    expect(content.text).toBe(MEDICAL_ORDER.text);
    expect(content.isAnnulled).toBe(false);
  });

  it("RF-DOC-07, RN-08: firma con el nombre de quien la registró y su matrícula; sin matrícula deja la línea en blanco", () => {
    expect(buildMedicalOrderPdfContent(MEDICAL_ORDER).signatureLines).toEqual([
      "Ana Prueba",
      "Matrícula MN 12345",
    ]);
    expect(
      buildMedicalOrderPdfContent({
        ...MEDICAL_ORDER,
        signerLicenseNumber: null,
      }).signatureLines,
    ).toEqual(["Ana Prueba", "Matrícula: ______________________"]);
  });

  it("RF-DOC-07: los datos de registro dicen cuándo, quién, con qué firma y hasta cuándo se podía corregir", () => {
    expect(buildMedicalOrderPdfContent(MEDICAL_ORDER).recordData).toEqual([
      {
        label: "Registrada",
        value: "20/11/2026 09:30 por Ana Prueba · Medicina paliativa",
        isWide: true,
      },
      {
        label: "Límite para modificarla o anularla",
        value: "21/11/2026 09:30",
      },
    ]);
    expect(
      buildMedicalOrderPdfContent({
        ...MEDICAL_ORDER,
        updatedAt: new Date("2026-11-20T13:00:00Z"),
      }).recordData,
    ).toContainEqual({
      label: "Última modificación",
      value: "20/11/2026 10:00",
    });
  });

  it("RF-DOC-07, R-12: una indicación anulada lo muestra con responsable y motivo; sin responsable registrado, lo omite", () => {
    const annulled = buildMedicalOrderPdfContent({
      ...MEDICAL_ORDER,
      annulment: {
        occurredAt: new Date("2026-11-20T14:00:00Z"),
        responsibleLabel: "Ana Prueba",
        reason: "Cargada en el huésped equivocado",
      },
    });
    const withoutResponsible = buildMedicalOrderPdfContent({
      ...MEDICAL_ORDER,
      annulment: {
        occurredAt: new Date("2026-11-20T14:00:00Z"),
        responsibleLabel: null,
        reason: "Cargada en el huésped equivocado",
      },
    });

    expect(annulled.isAnnulled).toBe(true);
    expect(annulled.recordData).toContainEqual({
      label: "Anulada",
      value:
        "20/11/2026 11:00 por Ana Prueba. Motivo: Cargada en el huésped equivocado",
      isWide: true,
    });
    expect(withoutResponsible.recordData).toContainEqual({
      label: "Anulada",
      value: "20/11/2026 11:00. Motivo: Cargada en el huésped equivocado",
      isWide: true,
    });
  });

  it("RF-DOC-07: incluye las notas aclaratorias con su fecha, autor y firma", () => {
    const content = buildMedicalOrderPdfContent({
      ...MEDICAL_ORDER,
      clarifications: [
        {
          id: "00000000-0000-4000-8000-000000000002",
          authorName: "Bruno Prueba",
          signature: "Enfermería",
          text: "Nota ficticia sobre la indicación.",
          createdAt: new Date("2026-11-20T18:00:00Z"),
        },
        {
          id: "00000000-0000-4000-8000-000000000003",
          authorName: null,
          signature: "Enfermería",
          text: "Otra nota ficticia.",
          createdAt: new Date("2026-11-20T19:00:00Z"),
        },
      ],
    });

    expect(content.clarifications).toEqual([
      {
        heading:
          "Nota aclaratoria · 20/11/2026 15:00 · Bruno Prueba · Enfermería",
        text: "Nota ficticia sobre la indicación.",
      },
      {
        heading:
          "Nota aclaratoria · 20/11/2026 16:00 · una persona que ya no tiene cuenta · Enfermería",
        text: "Otra nota ficticia.",
      },
    ]);
  });

  it("RF-DOC-07, RF-DOC-04: identifica cada hoja con el nombre, el número de historia clínica y el DNI", () => {
    expect(buildMedicalOrderPdfContent(MEDICAL_ORDER).footer).toBe(
      "Indicación de José María Núñez · Historia clínica N.° 42 · DNI 11.222.333",
    );
  });

  it("entra en una hoja A4 y sigue en otra cuando el texto lo requiere", async () => {
    const single = await renderMedicalOrderPdf(
      buildMedicalOrderPdfContent(MEDICAL_ORDER),
    );
    const long = await renderMedicalOrderPdf(
      buildMedicalOrderPdfContent({
        ...MEDICAL_ORDER,
        text: "Texto ficticio de una indicación larga. ".repeat(250),
      }),
    );

    expect(single.subarray(0, 5).toString()).toBe("%PDF-");
    expect(countPages(single)).toBe(1);
    expect(countPages(long)).toBeGreaterThan(1);
  });

  it("nombra el archivo con el apellido, el nombre, la fecha y la hora de registro", () => {
    expect(buildMedicalOrderPdfFileName(MEDICAL_ORDER)).toBe(
      "indicaciones-nunez-jose-maria-20261120-0930.pdf",
    );
  });
});
