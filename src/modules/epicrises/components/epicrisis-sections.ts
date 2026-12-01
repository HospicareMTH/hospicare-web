import type { EpicrisisField } from "../schemas";

export type EpicrisisSectionId =
  "diagnosis" | "family" | "homeCare" | "sedation";

export type EpicrisisFormSectionId = "closure" | EpicrisisSectionId;

// RF-DOC-01: las mismas 4 secciones que el documento impreso.
export const EPICRISIS_SECTION_IDS: EpicrisisSectionId[] = [
  "diagnosis",
  "family",
  "homeCare",
  "sedation",
];

export const EPICRISIS_FORM_SECTION_IDS: EpicrisisFormSectionId[] = [
  "closure",
  ...EPICRISIS_SECTION_IDS,
];

export const EPICRISIS_SECTION_LABELS: Record<EpicrisisFormSectionId, string> =
  {
    closure: "Cierre",
    diagnosis: "Diagnóstico y seguimiento",
    family: "Familia y acompañamiento",
    homeCare: "Tratamiento y soporte domiciliario",
    sedation: "Sedación y comentario",
  };

export const EPICRISIS_SECTIONS_LABEL = "Secciones de la epicrisis";

export const EPICRISIS_SECTION_FIELDS: Record<
  EpicrisisFormSectionId,
  EpicrisisField[]
> = {
  closure: [
    "reason",
    "deathPlace",
    "deathPlaceDetail",
    "careStartDate",
    "careEndDate",
    "healthInsuranceOptionId",
  ],
  diagnosis: [
    "oncologicalDisease",
    "metastasis",
    "nonOncologicalDisease",
    "diagnosisAwareness",
    "hasLostFollowUp",
    "hasConsultation",
    "specialist",
  ],
  family: [
    "hasFamilyMeeting",
    "hasMultifamilyMeetings",
    "coordinator",
    "hasSpiritualAssistance",
    "spiritualAssistant",
    "hasPsychologicalAssistance",
    "psychologicalAssistant",
  ],
  homeCare: [
    "hasOpioidTreatment",
    "opioidType",
    "opioidDemo",
    "opioidRoute",
    "hydrationRoute",
    "hasMedicalEmergency",
    "hasHomeNursing",
    "hasPermanentNursing",
    "permanentNursingTime",
    "hasFamilyCare",
    "hasOxygen",
    "hasSecretionAspiration",
    "hasOrthopedicBed",
    "hasAirMattress",
  ],
  sedation: [
    "hasSedation",
    "sedationMedicationOptionIds",
    "sedationReasonOptionIds",
    "sedationReasonOtherDetail",
    "comment",
  ],
};
