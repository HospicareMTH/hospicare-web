import { describeRecordAuthor } from "@/components/shared/record-author";
import type { CatalogFieldData } from "@/modules/catalogs";
import { formatDateTime, formatIsoDate } from "@/platform/dates";
import { formatDni } from "@/platform/dni";

import {
  type InterviewSectionId,
  YES_NO_FIELD_LABELS,
} from "./components/interview-sections";
import type { AdmissionInterviewDetailsInput } from "./schemas";
import type { AdmissionInterviewView, InterviewFormOptions } from "./service";

// RF-DOC-03: la pantalla y la carpeta muestran los mismos rótulos y valores.
export type InterviewItem = { label: string; value: string; isWide?: boolean };

const YES_LABEL = "Sí";
const NO_LABEL = "No";

function textValue(text: string): string {
  return text.trim();
}

function yesNoValue(value: boolean): string {
  return value ? YES_LABEL : NO_LABEL;
}

function optionLabels(
  catalogField: CatalogFieldData,
  selectedIds: string[],
): string {
  return catalogField.options
    .filter((option) => selectedIds.includes(option.id))
    .map((option) => option.label)
    .join(", ");
}

function singleOptionLabel(
  catalogField: CatalogFieldData,
  optionId: string,
): string {
  return optionId ? optionLabels(catalogField, [optionId]) : "";
}

export function buildInterviewSectionItems(
  interview: AdmissionInterviewDetailsInput,
  { catalogFields, religionOtherOptionId }: InterviewFormOptions,
): Record<InterviewSectionId, InterviewItem[]> {
  const isReligionOther =
    religionOtherOptionId !== null &&
    interview.religionOptionId === religionOtherOptionId;
  return {
    guest: [
      {
        label: "Fecha de entrevista",
        value: formatIsoDate(interview.interviewDate),
      },
      { label: "Nombre", value: interview.guestFirstName },
      { label: "Apellido", value: interview.guestLastName },
      {
        label: "Fecha de nacimiento",
        value: formatIsoDate(interview.guestBirthDate),
      },
      { label: "DNI", value: formatDni(interview.guestDni) },
      { label: "Dirección", value: interview.guestAddress },
      {
        label: "Obra social",
        value: singleOptionLabel(
          catalogFields.healthInsurance,
          interview.healthInsuranceOptionId,
        ),
      },
      {
        label: "Número de afiliado",
        value: textValue(interview.healthInsuranceMemberNumber),
      },
      {
        label: "Información general",
        value: singleOptionLabel(
          catalogFields.informationAwareness,
          interview.informationAwarenessOptionId,
        ),
      },
      {
        label: "Religión",
        value: isReligionOther
          ? `${singleOptionLabel(catalogFields.religion, interview.religionOptionId)}: ${interview.religionDetail}`
          : singleOptionLabel(
              catalogFields.religion,
              interview.religionOptionId,
            ),
      },
      {
        label: "ECOG",
        value: singleOptionLabel(
          catalogFields.ecogScore,
          interview.ecogScoreOptionId,
        ),
      },
      {
        label: "Antecedentes personales",
        value: textValue(interview.personalHistory),
        isWide: true,
      },
    ],
    interviewee: [
      {
        label: "Nombre y apellido del entrevistado",
        value: interview.intervieweeFullName,
      },
      { label: "Teléfono", value: textValue(interview.intervieweePhone) },
      {
        label: "Vínculo con el huésped",
        value: singleOptionLabel(
          catalogFields.relationship,
          interview.intervieweeRelationshipOptionId,
        ),
      },
      {
        label: "Médico de cabecera",
        value: singleOptionLabel(
          catalogFields.primaryDoctor,
          interview.primaryDoctorId,
        ),
      },
      { label: "Derivado por", value: textValue(interview.referredBy) },
      {
        label: "Composición familiar",
        value: textValue(interview.familyComposition),
        isWide: true,
      },
      {
        label: YES_NO_FIELD_LABELS.hasHomeCareDifficulties,
        value: yesNoValue(interview.hasHomeCareDifficulties),
      },
      {
        label: YES_NO_FIELD_LABELS.hasFuneralService,
        value: yesNoValue(interview.hasFuneralService),
      },
      {
        label: YES_NO_FIELD_LABELS.hasHomeCare,
        value: yesNoValue(interview.hasHomeCare),
      },
      {
        label: YES_NO_FIELD_LABELS.hasEmergencyService,
        value: yesNoValue(interview.hasEmergencyService),
      },
    ],
    clinical: [
      {
        label: "Enfermedad oncológica (tumor)",
        value: textValue(interview.tumor),
        isWide: true,
      },
      {
        label: YES_NO_FIELD_LABELS.hasMetastasis,
        value: interview.hasMetastasis
          ? `${YES_LABEL}: ${singleOptionLabel(catalogFields.metastasisLocation, interview.metastasisLocationOptionId)}`
          : NO_LABEL,
      },
      {
        label: "Tratamiento oncológico específico",
        value: singleOptionLabel(
          catalogFields.oncologicalTreatment,
          interview.oncologicalTreatmentOptionId,
        ),
      },
      {
        label: "Enfermedad no oncológica",
        value: textValue(interview.nonOncologicalDisease),
        isWide: true,
      },
      {
        label: "Cirugías",
        value: optionLabels(catalogFields.surgery, interview.surgeryOptionIds),
        isWide: true,
      },
      { label: "Radioterapia", value: textValue(interview.radiotherapy) },
      { label: "Quimioterapia", value: textValue(interview.chemotherapy) },
      { label: "Hemoterapia", value: textValue(interview.hemotherapy) },
      {
        label: YES_NO_FIELD_LABELS.hasOpioidTreatment,
        value: interview.hasOpioidTreatment
          ? `${YES_LABEL}: ${interview.opioid}`
          : NO_LABEL,
      },
      {
        label: "Otros medicamentos",
        value: textValue(interview.otherMedications),
        isWide: true,
      },
      {
        label: "Estudios complementarios",
        value: textValue(interview.complementaryStudies),
        isWide: true,
      },
    ],
  };
}

function describeRecordEvent(
  occurredAt: Date,
  actorName: string | null,
): string {
  return `${formatDateTime(occurredAt)} por ${describeRecordAuthor(actorName)}`;
}

export function buildInterviewRecordItems(
  interview: AdmissionInterviewView,
): InterviewItem[] {
  const items: InterviewItem[] = [
    {
      label: "Creada",
      value: describeRecordEvent(interview.createdAt, interview.createdByName),
    },
  ];
  if (interview.updatedAt.getTime() !== interview.createdAt.getTime()) {
    items.push({
      label: "Última modificación",
      value: describeRecordEvent(interview.updatedAt, interview.updatedByName),
    });
  }
  if (interview.annulment) {
    items.push({
      label: "Anulada",
      value: `${describeRecordEvent(interview.annulment.annulledAt, interview.annulment.annulledByName)}. Motivo: ${interview.annulment.reason}`,
      isWide: true,
    });
  }
  return items;
}
