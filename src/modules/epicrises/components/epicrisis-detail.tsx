"use client";

import { useState } from "react";

import { type DetailItem, DetailList } from "@/components/shared/detail-list";
import { SectionTabPanel, SectionTabs } from "@/components/shared/section-tabs";
import { formatIsoDate } from "@/platform/dates";
import { formatDni } from "@/platform/dni";

import {
  ADMINISTRATION_ROUTE_LABELS,
  DEATH_PLACE_LABELS,
  DIAGNOSIS_AWARENESS_LABELS,
  EPICRISIS_REASON_LABELS,
} from "../schemas";
import type { EpicrisisView } from "../service";

const DETAIL_ID_PREFIX = "epicrisis-detail";
const SECTIONS_LABEL = "Secciones de la epicrisis";
const YES_LABEL = "Sí";
const NO_LABEL = "No";

type EpicrisisSectionId = "diagnosis" | "family" | "homeCare" | "sedation";

// RF-DOC-01: las mismas 4 secciones que el documento impreso.
const SECTION_LABELS: Record<EpicrisisSectionId, string> = {
  diagnosis: "Diagnóstico y seguimiento",
  family: "Familia y acompañamiento",
  homeCare: "Tratamiento y soporte domiciliario",
  sedation: "Sedación y comentario",
};

const SECTION_IDS: EpicrisisSectionId[] = [
  "diagnosis",
  "family",
  "homeCare",
  "sedation",
];

function yesNoValue(value: boolean): string {
  return value ? YES_LABEL : NO_LABEL;
}

function dependentValue(isEnabled: boolean, detail: string | null): string {
  return isEnabled ? `${YES_LABEL}: ${detail ?? ""}` : NO_LABEL;
}

function describeCount(
  count: number,
  singular: string,
  plural: string,
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function describeDeathPlace(epicrisis: EpicrisisView): string {
  if (!epicrisis.deathPlace) {
    return "";
  }
  if (epicrisis.deathPlace === "other") {
    return `${DEATH_PLACE_LABELS.other}: ${epicrisis.deathPlaceDetail ?? ""}`;
  }
  return DEATH_PLACE_LABELS[epicrisis.deathPlace];
}

function buildClosureItems(epicrisis: EpicrisisView): DetailItem[] {
  const items: DetailItem[] = [
    { label: "Motivo", value: EPICRISIS_REASON_LABELS[epicrisis.reason] },
  ];
  // CA-15, RN-12: con motivo Alta no se muestra el lugar de fallecimiento.
  if (epicrisis.reason === "death") {
    items.push({
      label: "Lugar de fallecimiento",
      value: describeDeathPlace(epicrisis),
    });
  }
  items.push(
    {
      label: "Inicio de atención",
      value: formatIsoDate(epicrisis.careStartDate),
    },
    { label: "Fin de atención", value: formatIsoDate(epicrisis.careEndDate) },
    {
      label: "Días de seguimiento",
      value: describeCount(epicrisis.followUpDays, "día", "días"),
    },
    {
      label: "Edad al fin de atención",
      value: describeCount(epicrisis.guestAge, "año", "años"),
    },
    { label: "DNI", value: formatDni(epicrisis.guestDni) },
    {
      label: "Fecha de nacimiento",
      value: formatIsoDate(epicrisis.guestBirthDate),
    },
    { label: "Obra social", value: epicrisis.healthInsuranceLabel ?? "" },
  );
  return items;
}

function buildOpioidItems(epicrisis: EpicrisisView): DetailItem[] {
  const items: DetailItem[] = [
    {
      label: "Tratamiento opioide",
      value: yesNoValue(epicrisis.hasOpioidTreatment),
    },
  ];
  if (epicrisis.hasOpioidTreatment) {
    items.push(
      { label: "Tipo de opioide", value: epicrisis.opioidType ?? "" },
      { label: "DEMO", value: epicrisis.opioidDemo ?? "" },
      {
        label: "Vía del opioide",
        value: epicrisis.opioidRoute
          ? ADMINISTRATION_ROUTE_LABELS[epicrisis.opioidRoute]
          : "",
      },
    );
  }
  return items;
}

function buildSedationItems(epicrisis: EpicrisisView): DetailItem[] {
  const items: DetailItem[] = [
    { label: "Sedación", value: yesNoValue(epicrisis.hasSedation) },
  ];
  if (epicrisis.hasSedation) {
    items.push(
      {
        label: "Medicación",
        value: epicrisis.sedation.medicationLabels.join(", "),
      },
      {
        label: "Motivos",
        value: epicrisis.sedation.reasonLabels.join(", "),
      },
    );
  }
  if (epicrisis.sedationReasonOtherDetail) {
    items.push({
      label: "Detalle del otro motivo",
      value: epicrisis.sedationReasonOtherDetail,
    });
  }
  items.push({
    label: "Comentario",
    value: epicrisis.comment ?? "",
    isWide: true,
  });
  return items;
}

function buildSectionItems(
  epicrisis: EpicrisisView,
): Record<EpicrisisSectionId, DetailItem[]> {
  return {
    diagnosis: [
      {
        label: "Enfermedad oncológica",
        value: epicrisis.oncologicalDisease ?? "",
        isWide: true,
      },
      { label: "Metástasis", value: epicrisis.metastasis ?? "", isWide: true },
      {
        label: "Enfermedad no oncológica",
        value: epicrisis.nonOncologicalDisease ?? "",
        isWide: true,
      },
      {
        label: "Conocimiento del diagnóstico",
        value: DIAGNOSIS_AWARENESS_LABELS[epicrisis.diagnosisAwareness],
      },
      {
        label: "Pérdida de seguimiento",
        value: yesNoValue(epicrisis.hasLostFollowUp),
      },
      {
        label: "Interconsulta",
        value: dependentValue(epicrisis.hasConsultation, epicrisis.specialist),
      },
    ],
    family: [
      {
        label: "Reunión familiar",
        value: yesNoValue(epicrisis.hasFamilyMeeting),
      },
      {
        label: "Reuniones multifamiliares",
        value: yesNoValue(epicrisis.hasMultifamilyMeetings),
      },
      { label: "Coordinador", value: epicrisis.coordinator ?? "" },
      {
        label: "Asistencia espiritual",
        value: dependentValue(
          epicrisis.hasSpiritualAssistance,
          epicrisis.spiritualAssistant,
        ),
      },
      {
        label: "Asistencia psicológica",
        value: dependentValue(
          epicrisis.hasPsychologicalAssistance,
          epicrisis.psychologicalAssistant,
        ),
      },
    ],
    homeCare: [
      ...buildOpioidItems(epicrisis),
      {
        label: "Vía de hidratación",
        value: ADMINISTRATION_ROUTE_LABELS[epicrisis.hydrationRoute],
      },
      {
        label: "Emergencia médica",
        value: yesNoValue(epicrisis.hasMedicalEmergency),
      },
      {
        label: "Enfermería domiciliaria",
        value: yesNoValue(epicrisis.hasHomeNursing),
      },
      {
        label: "Enfermería permanente",
        value: dependentValue(
          epicrisis.hasPermanentNursing,
          epicrisis.permanentNursingTime,
        ),
      },
      {
        label: "Cuidado familiar",
        value: yesNoValue(epicrisis.hasFamilyCare),
      },
      { label: "Oxígeno", value: yesNoValue(epicrisis.hasOxygen) },
      {
        label: "Aspiración de secreciones",
        value: yesNoValue(epicrisis.hasSecretionAspiration),
      },
      {
        label: "Cama ortopédica",
        value: yesNoValue(epicrisis.hasOrthopedicBed),
      },
      { label: "Colchón de aire", value: yesNoValue(epicrisis.hasAirMattress) },
    ],
    sedation: buildSedationItems(epicrisis),
  };
}

export function EpicrisisDetail({ epicrisis }: { epicrisis: EpicrisisView }) {
  const [activeSectionId, setActiveSectionId] =
    useState<EpicrisisSectionId>("diagnosis");
  const sectionItems = buildSectionItems(epicrisis);

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="epicrisis-closure-title">
        <h2 id="epicrisis-closure-title" className="sr-only">
          Cierre
        </h2>
        <DetailList items={buildClosureItems(epicrisis)} />
      </section>
      <div className="flex flex-col gap-6">
        <SectionTabs
          idPrefix={DETAIL_ID_PREFIX}
          label={SECTIONS_LABEL}
          tabs={SECTION_IDS.map((sectionId) => ({
            id: sectionId,
            label: SECTION_LABELS[sectionId],
            hasErrors: false,
          }))}
          activeTabId={activeSectionId}
          onActiveTabChange={setActiveSectionId}
        />
        {SECTION_IDS.map((sectionId) => (
          <SectionTabPanel
            key={sectionId}
            idPrefix={DETAIL_ID_PREFIX}
            tabId={sectionId}
            activeTabId={activeSectionId}
          >
            <DetailList items={sectionItems[sectionId]} />
          </SectionTabPanel>
        ))}
      </div>
    </div>
  );
}
