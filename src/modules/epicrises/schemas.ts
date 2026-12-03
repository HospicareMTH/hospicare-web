import { z } from "zod";

import { EPICRISES_DESTINATION } from "@/components/shared/navigation";
import {
  optionalOptionIdSchema,
  optionalTextSchema,
  optionIdsSchema,
  pastOrTodayDateSchema,
} from "@/platform/field-validation";
import {
  type ListQuery,
  type ListSort,
  parseListQuery,
  readSearchParam,
  type SearchParams,
} from "@/platform/list-query";

import {
  ADMINISTRATION_ROUTES,
  type AdministrationRoute,
  DEATH_PLACES,
  type DeathPlace,
  DIAGNOSIS_AWARENESS_LEVELS,
  type DiagnosisAwareness,
  EPICRISIS_LONG_TEXT_MAX_LENGTH,
  EPICRISIS_REASONS,
  EPICRISIS_SHORT_TEXT_MAX_LENGTH,
  type EpicrisisReason,
} from "./tables";

export const EPICRISES_PATH = EPICRISES_DESTINATION.href;

export const epicrisisIdSchema = z.uuid();

export function buildEpicrisisPath(epicrisisId: string): string {
  return `${EPICRISES_PATH}/${epicrisisId}`;
}

export function buildEpicrisisPdfPath(epicrisisId: string): string {
  return `${buildEpicrisisPath(epicrisisId)}/pdf`;
}

export function buildEditEpicrisisPath(epicrisisId: string): string {
  return `${buildEpicrisisPath(epicrisisId)}/editar`;
}

export const NEW_EPICRISIS_PATH = `${EPICRISES_PATH}/nueva`;

export const GUEST_PARAMETER = "huesped";

export function buildNewEpicrisisPath(guestId: string): string {
  return `${NEW_EPICRISIS_PATH}?${new URLSearchParams({ [GUEST_PARAMETER]: guestId })}`;
}

export const EPICRISES_TABLE_KEY = "epicrises";

export const EPICRISES_EXPORT_PATH = "/epicrisis/exportar";
export const EPICRISES_EXPORT_FILE_NAME = "epicrisis";

export const EPICRISIS_REASON_LABELS: Record<EpicrisisReason, string> = {
  discharge: "Alta",
  death: "Fallecimiento",
};

export const DEATH_PLACE_LABELS: Record<DeathPlace, string> = {
  home: "Casa",
  hospital: "Hospital",
  hospice: "Hospice",
  other: "Otro",
};

// Campos de epicrisis (6.8): las 5 opciones del sistema anterior, sin catálogo.
export const DIAGNOSIS_AWARENESS_LABELS: Record<DiagnosisAwareness, string> = {
  family_did_not_tell: "No le dijeron, no quiere la familia",
  does_not_ask: "No pregunta",
  patient_does_not_want: "No quiere el paciente",
  not_able_to_receive: "No está en condiciones de recibirla",
  aware: "Sí",
};

export const ADMINISTRATION_ROUTE_LABELS: Record<AdministrationRoute, string> =
  {
    iv: "IV",
    oral: "Oral",
    sc: "SC",
  };

// Sección 8.2: activa editable, activa firme o anulada; el orden también ordena el listado.
export const EPICRISIS_STATUSES = ["editable", "firm", "annulled"] as const;

export type EpicrisisStatus = (typeof EPICRISIS_STATUSES)[number];

export const EPICRISIS_STATUS_LABELS: Record<EpicrisisStatus, string> = {
  editable: "Editable",
  firm: "Firme",
  annulled: "Anulada",
};

export const STATUS_FILTER_PARAMETER = "estado";

const STATUS_FILTER_VALUES = [
  { status: "editable", value: "editable" },
  { status: "firm", value: "firme" },
  { status: "annulled", value: "anulada" },
] as const satisfies readonly { status: EpicrisisStatus; value: string }[];

export const STATUS_FILTER_OPTIONS = STATUS_FILTER_VALUES.map(
  ({ status, value }) => ({ value, label: EPICRISIS_STATUS_LABELS[status] }),
);

export const EPICRISIS_SORT_KEYS = [
  "issuedAt",
  "guestName",
  "careEndDate",
  "status",
] as const;

export type EpicrisisSortKey = (typeof EPICRISIS_SORT_KEYS)[number];

export const DEFAULT_EPICRISIS_SORT: ListSort<EpicrisisSortKey> = {
  key: "issuedAt",
  isDescending: true,
};

export type EpicrisisListQuery = ListQuery<EpicrisisSortKey> & {
  status: EpicrisisStatus | null;
};

function parseStatusFilter(value: string | undefined): EpicrisisStatus | null {
  return (
    STATUS_FILTER_VALUES.find((filter) => filter.value === value)?.status ??
    null
  );
}

export function toStatusFilterValue(
  status: EpicrisisStatus | null,
): string | null {
  return (
    STATUS_FILTER_VALUES.find((filter) => filter.status === status)?.value ??
    null
  );
}

export function parseEpicrisisListQuery(
  searchParams: SearchParams,
): EpicrisisListQuery {
  return {
    ...parseListQuery(
      searchParams,
      EPICRISIS_SORT_KEYS,
      DEFAULT_EPICRISIS_SORT,
    ),
    status: parseStatusFilter(
      readSearchParam(searchParams, STATUS_FILTER_PARAMETER),
    ),
  };
}

function shortTextSchema(fieldLabel: string) {
  return optionalTextSchema(fieldLabel, EPICRISIS_SHORT_TEXT_MAX_LENGTH);
}

function longTextSchema(fieldLabel: string) {
  return optionalTextSchema(fieldLabel, EPICRISIS_LONG_TEXT_MAX_LENGTH);
}

const INVALID_CHOICE_MESSAGE =
  "La opción elegida no es válida. Actualizá la pantalla.";

function optionalChoiceSchema<Value extends string>(
  values: readonly [Value, ...Value[]],
) {
  return z
    .union([z.literal(""), z.enum(values)], { error: INVALID_CHOICE_MESSAGE })
    .transform((choice) => choice || null);
}

// La lista arranca sin valor elegido: vacío se rechaza con el mensaje del campo.
function requiredChoiceSchema<Value extends string>(
  values: readonly [Value, ...Value[]],
  missingMessage: string,
) {
  return z
    .union([z.literal(""), z.enum(values)], { error: INVALID_CHOICE_MESSAGE })
    .pipe(z.enum(values, { error: missingMessage }));
}

export const EPICRISIS_DEPENDENT_FIELD_MESSAGES = {
  deathPlace: "Elegí el lugar de fallecimiento.",
  deathPlaceDetail: "Escribí el lugar de fallecimiento.",
  specialist: "Escribí el especialista de la interconsulta.",
  spiritualAssistant: "Escribí quién dio la asistencia espiritual.",
  psychologicalAssistant: "Escribí quién dio la asistencia psicológica.",
  opioidType: "Escribí el tipo de opioide.",
  opioidDemo: "Escribí la DEMO.",
  opioidRoute: "Elegí la vía del opioide.",
  permanentNursingTime: "Escribí el tiempo de enfermería permanente.",
  sedationMedicationOptionIds: "Elegí al menos una medicación.",
  sedationReasonOptionIds: "Elegí al menos un motivo de sedación.",
  sedationReasonOtherDetail: "Escribí el detalle del otro motivo.",
} as const;

type DependentField = keyof typeof EPICRISIS_DEPENDENT_FIELD_MESSAGES;

export const CARE_DATES_ORDER_MESSAGE =
  "El fin de atención no puede ser anterior al inicio.";

const REQUIRED_CHOICE_FIELDS: ReadonlySet<PropertyKey> = new Set([
  "reason",
  "diagnosisAwareness",
  "hydrationRoute",
]);

// Si solo falta elegir una lista obligatoria, el resto ya es válido y conviene marcar todo de una vez.
function hasOnlyRequiredChoiceIssues(payload: z.core.ParsePayload): boolean {
  return payload.issues.every((issue) =>
    REQUIRED_CHOICE_FIELDS.has(issue.path?.[0] ?? ""),
  );
}

export const epicrisisInputSchema = z
  .object({
    reason: requiredChoiceSchema(EPICRISIS_REASONS, "Elegí el motivo."),
    deathPlace: optionalChoiceSchema(DEATH_PLACES),
    deathPlaceDetail: shortTextSchema("El lugar de fallecimiento"),
    careStartDate: pastOrTodayDateSchema("La fecha de inicio de atención"),
    careEndDate: pastOrTodayDateSchema("La fecha de fin de atención"),
    healthInsuranceOptionId: optionalOptionIdSchema,
    oncologicalDisease: longTextSchema("La enfermedad oncológica"),
    metastasis: longTextSchema("La metástasis"),
    nonOncologicalDisease: longTextSchema("La enfermedad no oncológica"),
    diagnosisAwareness: requiredChoiceSchema(
      DIAGNOSIS_AWARENESS_LEVELS,
      "Elegí qué conoce del diagnóstico.",
    ),
    hasLostFollowUp: z.boolean(),
    hasConsultation: z.boolean(),
    specialist: shortTextSchema("El especialista"),
    hasMultifamilyMeetings: z.boolean(),
    hasFamilyMeeting: z.boolean(),
    coordinator: shortTextSchema("El coordinador"),
    hasSpiritualAssistance: z.boolean(),
    spiritualAssistant: shortTextSchema("Quién dio la asistencia espiritual"),
    hasPsychologicalAssistance: z.boolean(),
    psychologicalAssistant: shortTextSchema(
      "Quién dio la asistencia psicológica",
    ),
    hasOpioidTreatment: z.boolean(),
    opioidType: shortTextSchema("El tipo de opioide"),
    opioidDemo: shortTextSchema("La DEMO"),
    opioidRoute: optionalChoiceSchema(ADMINISTRATION_ROUTES),
    hasMedicalEmergency: z.boolean(),
    hasHomeNursing: z.boolean(),
    hasFamilyCare: z.boolean(),
    hasPermanentNursing: z.boolean(),
    permanentNursingTime: shortTextSchema("El tiempo de enfermería permanente"),
    hasOxygen: z.boolean(),
    hasSecretionAspiration: z.boolean(),
    hasOrthopedicBed: z.boolean(),
    hasAirMattress: z.boolean(),
    hydrationRoute: requiredChoiceSchema(
      ADMINISTRATION_ROUTES,
      "Elegí la vía de hidratación.",
    ),
    hasSedation: z.boolean(),
    sedationMedicationOptionIds: optionIdsSchema,
    sedationReasonOptionIds: optionIdsSchema,
    sedationReasonOtherDetail: shortTextSchema("El detalle del otro motivo"),
    comment: longTextSchema("El comentario"),
  })
  // RN-13: los datos que se habilitan pasan a ser obligatorios.
  .superRefine(
    (input, context) => {
      const isDeath = input.reason === "death";
      const missingWhenEnabled: [DependentField, boolean][] = [
        ["deathPlace", isDeath && input.deathPlace === null],
        [
          "deathPlaceDetail",
          isDeath &&
            input.deathPlace === "other" &&
            input.deathPlaceDetail === null,
        ],
        ["specialist", input.hasConsultation && input.specialist === null],
        [
          "spiritualAssistant",
          input.hasSpiritualAssistance && input.spiritualAssistant === null,
        ],
        [
          "psychologicalAssistant",
          input.hasPsychologicalAssistance &&
            input.psychologicalAssistant === null,
        ],
        ["opioidType", input.hasOpioidTreatment && input.opioidType === null],
        ["opioidDemo", input.hasOpioidTreatment && input.opioidDemo === null],
        ["opioidRoute", input.hasOpioidTreatment && input.opioidRoute === null],
        [
          "permanentNursingTime",
          input.hasPermanentNursing && input.permanentNursingTime === null,
        ],
        [
          "sedationMedicationOptionIds",
          input.hasSedation && input.sedationMedicationOptionIds.length === 0,
        ],
        [
          "sedationReasonOptionIds",
          input.hasSedation && input.sedationReasonOptionIds.length === 0,
        ],
      ];
      for (const [field, isMissing] of missingWhenEnabled) {
        if (isMissing) {
          context.addIssue({
            code: "custom",
            path: [field],
            message: EPICRISIS_DEPENDENT_FIELD_MESSAGES[field],
          });
        }
      }
      if (input.careEndDate < input.careStartDate) {
        context.addIssue({
          code: "custom",
          path: ["careEndDate"],
          message: CARE_DATES_ORDER_MESSAGE,
        });
      }
    },
    { when: hasOnlyRequiredChoiceIssues },
  )
  // RN-12: un dato que ya no se habilita se guarda vacío.
  .transform((input) => {
    const isDeath = input.reason === "death";
    return {
      ...input,
      deathPlace: isDeath ? input.deathPlace : null,
      deathPlaceDetail:
        isDeath && input.deathPlace === "other" ? input.deathPlaceDetail : null,
      specialist: input.hasConsultation ? input.specialist : null,
      spiritualAssistant: input.hasSpiritualAssistance
        ? input.spiritualAssistant
        : null,
      psychologicalAssistant: input.hasPsychologicalAssistance
        ? input.psychologicalAssistant
        : null,
      opioidType: input.hasOpioidTreatment ? input.opioidType : null,
      opioidDemo: input.hasOpioidTreatment ? input.opioidDemo : null,
      opioidRoute: input.hasOpioidTreatment ? input.opioidRoute : null,
      permanentNursingTime: input.hasPermanentNursing
        ? input.permanentNursingTime
        : null,
      sedationMedicationOptionIds: input.hasSedation
        ? input.sedationMedicationOptionIds
        : [],
      sedationReasonOptionIds: input.hasSedation
        ? input.sedationReasonOptionIds
        : [],
      sedationReasonOtherDetail: input.hasSedation
        ? input.sedationReasonOtherDetail
        : null,
    };
  });

export type EpicrisisInput = z.input<typeof epicrisisInputSchema>;

export type EpicrisisDetails = z.output<typeof epicrisisInputSchema>;

export type EpicrisisField = keyof EpicrisisInput;
