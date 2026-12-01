import { formatIsoDate } from "@/platform/dates";
import { formatDni } from "@/platform/dni";

import type { EpicrisisSectionId } from "./components/epicrisis-sections";
import {
  ADMINISTRATION_ROUTE_LABELS,
  DEATH_PLACE_LABELS,
  DIAGNOSIS_AWARENESS_LABELS,
  EPICRISIS_REASON_LABELS,
} from "./schemas";
import type { EpicrisisView } from "./service";

// RF-DOC-01: la pantalla y el documento impreso muestran los mismos rótulos y valores.
export type EpicrisisItem = { label: string; value: string; isWide?: boolean };

const YES_LABEL = "Sí";
const NO_LABEL = "No";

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

export function buildClosureItems(epicrisis: EpicrisisView): EpicrisisItem[] {
  const items: EpicrisisItem[] = [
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

function buildOpioidItems(epicrisis: EpicrisisView): EpicrisisItem[] {
  const items: EpicrisisItem[] = [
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

function buildSedationItems(epicrisis: EpicrisisView): EpicrisisItem[] {
  const items: EpicrisisItem[] = [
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

export function buildSectionItems(
  epicrisis: EpicrisisView,
): Record<EpicrisisSectionId, EpicrisisItem[]> {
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
