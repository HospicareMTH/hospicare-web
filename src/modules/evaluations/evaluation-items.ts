import { describeRecordEvent } from "@/components/shared/record-author";
import { formatIsoDate } from "@/platform/dates";

import {
  CAM_CRITERIA,
  ESAS_SCORE_MARKS,
  ESAS_SYMPTOMS,
  NOT_EVALUATED_LABEL,
  PAIN_DETAIL_FIELDS,
  type PhysicalEvaluationCatalogField,
} from "./schemas";
import type { CamEvaluationView, PhysicalEvaluationView } from "./service";

// RF-DOC-03: la pantalla y la carpeta muestran los mismos rótulos y valores.
export type EvaluationItem<Value = string> = {
  label: string;
  value: Value | string;
  isWide?: boolean;
};

export type PhysicalEvaluationBlock = {
  id: string;
  title: string;
  items: EvaluationItem[];
  notice: string | null;
};

export type PhysicalEvaluationPart = {
  id: "esas" | "nursing";
  title: string;
  items: EvaluationItem[];
  blocks: PhysicalEvaluationBlock[];
};

const YES_LABEL = "Sí";
const NO_LABEL = "No";
export const WITHOUT_PAIN_NOTICE = "Sin dolor en la ESAS.";

function describeYesNo(value: boolean): string {
  return value ? YES_LABEL : NO_LABEL;
}

function describeAnswer(answer: boolean | null): string {
  return answer === null ? NOT_EVALUATED_LABEL : describeYesNo(answer);
}

function describeScore(score: number | null): string {
  if (score === null) {
    return "";
  }
  const mark = ESAS_SCORE_MARKS[score];
  return mark ? `${score} (${mark})` : String(score);
}

function buildEvaluationDateItem(evaluationDate: string): EvaluationItem {
  return {
    label: "Fecha de la evaluación",
    value: formatIsoDate(evaluationDate),
  };
}

// La pantalla muestra el resultado resaltado; la carpeta, como texto.
export function buildCamEvaluationItems<ResultValue>(
  evaluation: CamEvaluationView,
  resultValue: ResultValue,
): EvaluationItem<ResultValue>[] {
  return [
    { label: "Resultado", value: resultValue },
    buildEvaluationDateItem(evaluation.input.evaluationDate),
    ...CAM_CRITERIA.map(({ key, label }) => ({
      label,
      value: describeAnswer(evaluation.input[key]),
    })),
    {
      label: "Observaciones",
      value: evaluation.input.observations,
      isWide: true,
    },
  ];
}

// RF-DOC-03: el resumen de ingreso de la carpeta toma la fecha y el resultado de la CAM.
export function buildCamSummaryItems(
  evaluation: CamEvaluationView,
  resultValue: string,
): EvaluationItem[] {
  return [
    buildEvaluationDateItem(evaluation.input.evaluationDate),
    { label: "Resultado", value: resultValue },
  ];
}

// RF-DOC-03: el resumen de ingreso de la carpeta toma el ECOG y la ESAS de la evaluación física.
export function buildPhysicalSummaryItems(
  evaluation: PhysicalEvaluationView,
): EvaluationItem[] {
  return [
    {
      label: "ECOG",
      value: evaluation.optionLabels.ecogScoreOptionId.join(", "),
    },
    ...buildEsasItems(evaluation),
  ];
}

function buildEsasItems(evaluation: PhysicalEvaluationView): EvaluationItem[] {
  return ESAS_SYMPTOMS.map(({ key, label }) => ({
    label,
    value: describeScore(evaluation.input[key]),
  }));
}

export function buildPhysicalEvaluationLeadItems(
  evaluation: PhysicalEvaluationView,
): EvaluationItem[] {
  return [buildEvaluationDateItem(evaluation.input.evaluationDate)];
}

// RF-FIS-02: la pantalla y la carpeta repiten las dos partes del formulario.
export function buildPhysicalEvaluationParts(
  evaluation: PhysicalEvaluationView,
): PhysicalEvaluationPart[] {
  return [
    {
      id: "esas",
      title: "Escala de síntomas (ESAS)",
      items: buildEsasItems(evaluation),
      blocks: [],
    },
    {
      id: "nursing",
      title: "Evaluación de ingreso de enfermería",
      items: [],
      blocks: buildNursingBlocks(evaluation),
    },
  ];
}

function buildNursingBlocks(
  evaluation: PhysicalEvaluationView,
): PhysicalEvaluationBlock[] {
  const { input, optionLabels } = evaluation;
  const labelsOf = (field: PhysicalEvaluationCatalogField) =>
    optionLabels[field].join(", ");
  const hasPain = input.painScore !== null && input.painScore > 0;
  return [
    {
      id: "vital-signs",
      title: "Signos vitales",
      items: [
        { label: "Frecuencia cardíaca", value: input.heartRate },
        { label: "Presión arterial", value: input.bloodPressure },
        { label: "Frecuencia respiratoria", value: input.respiratoryRate },
        { label: "Temperatura", value: input.temperature },
      ],
      notice: null,
    },
    {
      id: "pain",
      title: "Dolor",
      items: hasPain
        ? PAIN_DETAIL_FIELDS.map(({ key, label }) => ({
            label,
            value: input[key],
          }))
        : [],
      notice: hasPain ? null : WITHOUT_PAIN_NOTICE,
    },
    {
      id: "mobility",
      title: "Movilidad",
      items: [
        { label: "Deambulación", value: labelsOf("ambulationOptionId") },
        {
          label: "Causa de la deambulación",
          value: labelsOf("ambulationCauseOptionId"),
        },
        ...(input.neurologicalLesionDetail
          ? [
              {
                label: "Detalle de la lesión neurológica",
                value: input.neurologicalLesionDetail,
              },
            ]
          : []),
        { label: "ECOG", value: labelsOf("ecogScoreOptionId") },
        {
          label: "Traslado al baño",
          value: labelsOf("bathroomTransferOptionId"),
        },
      ],
      notice: null,
    },
    {
      id: "personal-care",
      title: "Cuidado personal",
      items: [
        { label: "Higiene", value: labelsOf("hygieneOptionIds") },
        { label: "Boca", value: labelsOf("mouthOptionIds") },
      ],
      notice: null,
    },
    {
      id: "feeding",
      title: "Alimentación",
      items: [
        { label: "Deglución", value: labelsOf("swallowingOptionId") },
        { label: "Nutrición", value: labelsOf("nutritionOptionId") },
        { label: "Hidratación", value: labelsOf("hydrationOptionId") },
        {
          label: "Forma de hidratación",
          value: labelsOf("hydrationRouteOptionId"),
        },
        { label: "Abdomen", value: labelsOf("abdomenOptionId") },
      ],
      notice: null,
    },
    {
      id: "elimination",
      title: "Eliminación",
      items: [
        { label: "Diuresis", value: labelsOf("diuresisOptionId") },
        { label: "Orinas", value: labelsOf("urineOptionId") },
        {
          label: "Fecha de la última catarsis",
          value: input.lastCatarsisDate
            ? formatIsoDate(input.lastCatarsisDate)
            : "",
        },
        { label: "Catarsis", value: labelsOf("catarsisOptionIds") },
        {
          label: "Consistencia de la catarsis",
          value: labelsOf("catarsisConsistencyOptionIds"),
        },
      ],
      notice: null,
    },
    {
      id: "respiratory",
      title: "Respiratorio",
      items: [
        {
          label: "Aparato respiratorio",
          value: labelsOf("respiratoryOptionId"),
        },
        { label: "Tipo de expectoración", value: input.expectorationType },
      ],
      notice: null,
    },
    {
      id: "skin",
      title: "Piel",
      items: [
        {
          label: "Úlceras por presión",
          value: describeYesNo(input.hasPressureUlcers),
        },
        ...(input.hasPressureUlcers
          ? [
              { label: "Estadio", value: input.pressureUlcerStage },
              {
                label: "Lugar de las úlceras",
                value: input.pressureUlcerLocation,
              },
            ]
          : []),
        {
          label: "Otras lesiones de piel",
          value: input.otherSkinLesions,
          isWide: true,
        },
      ],
      notice: null,
    },
    {
      id: "others",
      title: "Otros",
      items: [
        { label: "Edemas", value: describeYesNo(input.hasEdemas) },
        ...(input.hasEdemas
          ? [{ label: "Lugar de los edemas", value: input.edemaLocation }]
          : []),
        { label: "Ostomías", value: describeYesNo(input.hasOstomies) },
        ...(input.hasOstomies
          ? [{ label: "Tipo de ostomía", value: input.ostomyType }]
          : []),
        {
          label: "Otros trastornos",
          value: input.otherDisorders,
          isWide: true,
        },
        { label: "Plan de cuidados", value: input.carePlan, isWide: true },
      ],
      notice: null,
    },
  ];
}

export function buildEvaluationRecordItems(evaluation: {
  createdAt: Date;
  createdByName: string | null;
  updatedAt: Date;
  updatedByName: string | null;
}): EvaluationItem[] {
  const items: EvaluationItem[] = [
    {
      label: "Creada",
      value: describeRecordEvent(
        evaluation.createdAt,
        evaluation.createdByName,
      ),
    },
  ];
  if (evaluation.updatedAt.getTime() !== evaluation.createdAt.getTime()) {
    items.push({
      label: "Última modificación",
      value: describeRecordEvent(
        evaluation.updatedAt,
        evaluation.updatedByName,
      ),
    });
  }
  return items;
}
