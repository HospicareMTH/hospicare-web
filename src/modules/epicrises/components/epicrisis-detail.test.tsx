import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { EpicrisisView } from "../service";
import { EpicrisisDetail } from "./epicrisis-detail";

const ISSUED_AT = new Date("2026-11-20T12:00:00Z");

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
  diagnosisAwareness: "not_able_to_receive",
  healthInsuranceOptionId: null,
  healthInsuranceLabel: null,
  oncologicalDisease: "Cáncer de pulmón",
  metastasis: null,
  nonOncologicalDisease: null,
  hasLostFollowUp: false,
  hasConsultation: true,
  specialist: "Clínica médica",
  hasMultifamilyMeetings: false,
  hasFamilyMeeting: true,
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
  hasFamilyCare: true,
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
  issuerLicenseNumber: null,
  createdAt: ISSUED_AT,
  updatedAt: ISSUED_AT,
  editableUntil: new Date("2026-11-21T12:00:00Z"),
  status: "editable",
  sedation: { medicationLabels: [], reasonLabels: [] },
  createdByUserId: null,
  lastUpdate: null,
  annulment: null,
};

function valueOf(label: string): HTMLElement {
  const term = screen.getByText(label, { selector: "dt" });
  const value = term.nextElementSibling;
  if (!(value instanceof HTMLElement)) {
    throw new Error(`No hay valor para ${label}.`);
  }
  return value;
}

function openSection(name: string) {
  fireEvent.click(screen.getByRole("tab", { name }));
}

describe("EpicrisisDetail", () => {
  it("RF-EPI-04, RF-EPI-05: muestra el cierre con días, edad y los vacíos como Sin cargar", () => {
    render(<EpicrisisDetail epicrisis={EPICRISIS} />);

    expect(valueOf("Motivo")).toHaveTextContent("Alta");
    expect(valueOf("Fin de atención")).toHaveTextContent("20/11/2026");
    expect(valueOf("Días de seguimiento")).toHaveTextContent("8 días");
    expect(valueOf("Edad al fin de atención")).toHaveTextContent("76 años");
    expect(valueOf("DNI")).toHaveTextContent("11.222.333");
    expect(valueOf("Obra social")).toHaveTextContent("Sin cargar");
  });

  it("CA-15, RN-12: con motivo Alta no muestra el lugar de fallecimiento", () => {
    render(<EpicrisisDetail epicrisis={EPICRISIS} />);

    expect(
      screen.queryByText("Lugar de fallecimiento", { selector: "dt" }),
    ).toBeNull();
  });

  it("Campos de epicrisis: con Fallecimiento en Otro muestra el detalle del lugar", () => {
    render(
      <EpicrisisDetail
        epicrisis={{
          ...EPICRISIS,
          reason: "death",
          deathPlace: "other",
          deathPlaceDetail: "Casa de una hija",
        }}
      />,
    );

    expect(valueOf("Motivo")).toHaveTextContent("Fallecimiento");
    expect(valueOf("Lugar de fallecimiento")).toHaveTextContent(
      "Otro: Casa de una hija",
    );
  });

  it("RF-DOC-01: ordena los datos en las 4 secciones del documento", () => {
    render(<EpicrisisDetail epicrisis={EPICRISIS} />);

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Diagnóstico y seguimiento",
      "Familia y acompañamiento",
      "Tratamiento y soporte domiciliario",
      "Sedación y comentario",
    ]);
    expect(valueOf("Conocimiento del diagnóstico")).toHaveTextContent(
      "No está en condiciones de recibirla",
    );
    expect(valueOf("Interconsulta")).toHaveTextContent("Sí: Clínica médica");
  });

  it("RN-12: sin tratamiento opioide no muestra tipo, DEMO ni vía", () => {
    render(<EpicrisisDetail epicrisis={EPICRISIS} />);
    openSection("Tratamiento y soporte domiciliario");

    expect(valueOf("Tratamiento opioide")).toHaveTextContent("No");
    expect(screen.queryByText("DEMO", { selector: "dt" })).toBeNull();
    expect(valueOf("Vía de hidratación")).toHaveTextContent("Oral");
  });

  it("Campos de epicrisis: con sedación muestra medicación, motivos y el detalle del otro motivo", () => {
    render(
      <EpicrisisDetail
        epicrisis={{
          ...EPICRISIS,
          hasSedation: true,
          sedationReasonOtherDetail: "Tos persistente",
          sedation: {
            medicationLabels: ["Midazolam", "Morfina"],
            reasonLabels: ["Delirio", "Otro"],
          },
        }}
      />,
    );
    openSection("Sedación y comentario");

    expect(valueOf("Medicación")).toHaveTextContent("Midazolam, Morfina");
    expect(valueOf("Motivos")).toHaveTextContent("Delirio, Otro");
    expect(valueOf("Detalle del otro motivo")).toHaveTextContent(
      "Tos persistente",
    );
    expect(valueOf("Comentario")).toHaveTextContent("Sin cargar");
  });
});
