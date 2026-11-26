import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { ANNULMENT_REASON_LIMITS } from "@/platform/field-validation";

export const EPICRISIS_REASONS = ["discharge", "death"] as const;

export type EpicrisisReason = (typeof EPICRISIS_REASONS)[number];

export const DEATH_PLACES = ["home", "hospital", "hospice", "other"] as const;

export type DeathPlace = (typeof DEATH_PLACES)[number];

export const DIAGNOSIS_AWARENESS_LEVELS = [
  "family_did_not_tell",
  "does_not_ask",
  "patient_does_not_want",
  "not_able_to_receive",
  "aware",
] as const;

export type DiagnosisAwareness = (typeof DIAGNOSIS_AWARENESS_LEVELS)[number];

export const ADMINISTRATION_ROUTES = ["iv", "oral", "sc"] as const;

export type AdministrationRoute = (typeof ADMINISTRATION_ROUTES)[number];

export const EPICRISIS_SHORT_TEXT_MAX_LENGTH = 200;
export const EPICRISIS_LONG_TEXT_MAX_LENGTH = 2000;

function allowedValuesCheck(
  name: string,
  column: AnyPgColumn,
  values: readonly string[],
) {
  const allowedValues = values.map((value) => `'${value}'`).join(", ");
  return check(name, sql`${column} in (${sql.raw(allowedValues)})`);
}

function maxLengthChecks(
  maxLength: number,
  columns: Record<string, AnyPgColumn>,
) {
  return Object.entries(columns).map(([name, column]) =>
    check(
      `epicrises_${name}_length`,
      sql`char_length(${column}) <= ${sql.raw(String(maxLength))}`,
    ),
  );
}

export const epicrises = pgTable(
  "epicrises",
  {
    id: uuid().primaryKey().defaultRandom(),
    guestId: uuid().notNull(),
    // RN-09: la identidad se copia al emitir y no sigue los cambios del huésped.
    guestFirstName: text().notNull(),
    guestLastName: text().notNull(),
    guestDni: text().notNull(),
    guestBirthDate: date({ mode: "string" }).notNull(),
    guestAge: smallint().notNull(),
    reason: text({ enum: EPICRISIS_REASONS }).notNull(),
    deathPlace: text({ enum: DEATH_PLACES }),
    deathPlaceDetail: text(),
    careStartDate: date({ mode: "string" }).notNull(),
    careEndDate: date({ mode: "string" }).notNull(),
    followUpDays: integer().notNull(),
    diagnosisAwareness: text({ enum: DIAGNOSIS_AWARENESS_LEVELS }).notNull(),
    healthInsuranceOptionId: uuid(),
    // 14.3: un documento legal guarda la etiqueta que tenía la opción al guardarse.
    healthInsuranceLabel: text(),
    oncologicalDisease: text(),
    metastasis: text(),
    nonOncologicalDisease: text(),
    hasLostFollowUp: boolean().notNull(),
    hasConsultation: boolean().notNull(),
    specialist: text(),
    hasMultifamilyMeetings: boolean().notNull(),
    hasFamilyMeeting: boolean().notNull(),
    coordinator: text(),
    hasSpiritualAssistance: boolean().notNull(),
    spiritualAssistant: text(),
    hasPsychologicalAssistance: boolean().notNull(),
    psychologicalAssistant: text(),
    hasOpioidTreatment: boolean().notNull(),
    opioidType: text(),
    opioidDemo: text(),
    opioidRoute: text({ enum: ADMINISTRATION_ROUTES }),
    hasMedicalEmergency: boolean().notNull(),
    hasHomeNursing: boolean().notNull(),
    hasFamilyCare: boolean().notNull(),
    hasPermanentNursing: boolean().notNull(),
    permanentNursingTime: text(),
    hasOxygen: boolean().notNull(),
    hasSecretionAspiration: boolean().notNull(),
    hasOrthopedicBed: boolean().notNull(),
    hasAirMattress: boolean().notNull(),
    hydrationRoute: text({ enum: ADMINISTRATION_ROUTES }).notNull(),
    hasSedation: boolean().notNull(),
    sedationReasonOtherDetail: text(),
    comment: text(),
    // RF-DOC-01: la firma se copia al emitir, igual que la identidad.
    issuerName: text().notNull(),
    issuerLicenseNumber: text(),
    createdByUserId: text(),
    updatedByUserId: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // RF-EPI-06: el límite se fija al emitir y no cambia con la configuración.
    editableUntil: timestamp({ withTimezone: true }).notNull(),
    annulledAt: timestamp({ withTimezone: true }),
    annulledByUserId: text(),
    annulmentReason: text(),
  },
  (table) => [
    // RF-EPI-02: un huésped tiene a lo sumo una epicrisis activa.
    uniqueIndex("epicrises_active_guest_unique")
      .on(table.guestId)
      .where(sql`${table.annulledAt} is null`),
    index("epicrises_created_at_index").on(table.createdAt),
    allowedValuesCheck(
      "epicrises_reason_values",
      table.reason,
      EPICRISIS_REASONS,
    ),
    allowedValuesCheck(
      "epicrises_death_place_values",
      table.deathPlace,
      DEATH_PLACES,
    ),
    allowedValuesCheck(
      "epicrises_diagnosis_awareness_values",
      table.diagnosisAwareness,
      DIAGNOSIS_AWARENESS_LEVELS,
    ),
    allowedValuesCheck(
      "epicrises_opioid_route_values",
      table.opioidRoute,
      ADMINISTRATION_ROUTES,
    ),
    allowedValuesCheck(
      "epicrises_hydration_route_values",
      table.hydrationRoute,
      ADMINISTRATION_ROUTES,
    ),
    check(
      "epicrises_guest_dni_format",
      sql`${table.guestDni} ~ '^[1-9][0-9]{6,7}$'`,
    ),
    check(
      "epicrises_guest_age_matches_care_end",
      sql`${table.guestAge} = date_part('year', age(${table.careEndDate}, ${table.guestBirthDate}))`,
    ),
    check(
      "epicrises_care_dates_order",
      sql`${table.careEndDate} >= ${table.careStartDate}`,
    ),
    check(
      "epicrises_follow_up_days_match_care_dates",
      sql`${table.followUpDays} = ${table.careEndDate} - ${table.careStartDate}`,
    ),
    check(
      "epicrises_editable_until_after_creation",
      sql`${table.editableUntil} >= ${table.createdAt}`,
    ),
    // RN-12 y RN-13: cada dato dependiente existe si y solo si lo habilita su respuesta.
    check(
      "epicrises_death_place_dependency",
      sql`(${table.reason} = 'death') = (${table.deathPlace} is not null)`,
    ),
    check(
      "epicrises_death_place_detail_dependency",
      sql`(${table.deathPlace} is not distinct from 'other') = (${table.deathPlaceDetail} is not null)`,
    ),
    check(
      "epicrises_health_insurance_label_dependency",
      sql`(${table.healthInsuranceOptionId} is null) = (${table.healthInsuranceLabel} is null)`,
    ),
    check(
      "epicrises_specialist_dependency",
      sql`${table.hasConsultation} = (${table.specialist} is not null)`,
    ),
    check(
      "epicrises_spiritual_assistant_dependency",
      sql`${table.hasSpiritualAssistance} = (${table.spiritualAssistant} is not null)`,
    ),
    check(
      "epicrises_psychological_assistant_dependency",
      sql`${table.hasPsychologicalAssistance} = (${table.psychologicalAssistant} is not null)`,
    ),
    check(
      "epicrises_opioid_dependency",
      sql`(
        ${table.hasOpioidTreatment}
        and ${table.opioidType} is not null
        and ${table.opioidDemo} is not null
        and ${table.opioidRoute} is not null
      ) or (
        not ${table.hasOpioidTreatment}
        and ${table.opioidType} is null
        and ${table.opioidDemo} is null
        and ${table.opioidRoute} is null
      )`,
    ),
    check(
      "epicrises_permanent_nursing_dependency",
      sql`${table.hasPermanentNursing} = (${table.permanentNursingTime} is not null)`,
    ),
    check(
      "epicrises_sedation_detail_dependency",
      sql`${table.hasSedation} or ${table.sedationReasonOtherDetail} is null`,
    ),
    check(
      "epicrises_issuer_name_present",
      sql`char_length(${table.issuerName}) > 0`,
    ),
    check(
      "epicrises_annulment_completeness",
      sql`(${table.annulledAt} is null) = (${table.annulmentReason} is null)`,
    ),
    check(
      "epicrises_annulment_reason_length",
      sql`char_length(${table.annulmentReason}) between ${sql.raw(String(ANNULMENT_REASON_LIMITS.minLength))} and ${sql.raw(String(ANNULMENT_REASON_LIMITS.maxLength))}`,
    ),
    ...maxLengthChecks(EPICRISIS_SHORT_TEXT_MAX_LENGTH, {
      death_place_detail: table.deathPlaceDetail,
      specialist: table.specialist,
      coordinator: table.coordinator,
      spiritual_assistant: table.spiritualAssistant,
      psychological_assistant: table.psychologicalAssistant,
      opioid_type: table.opioidType,
      opioid_demo: table.opioidDemo,
      permanent_nursing_time: table.permanentNursingTime,
      sedation_reason_other_detail: table.sedationReasonOtherDetail,
    }),
    ...maxLengthChecks(EPICRISIS_LONG_TEXT_MAX_LENGTH, {
      oncological_disease: table.oncologicalDisease,
      metastasis: table.metastasis,
      non_oncological_disease: table.nonOncologicalDisease,
      comment: table.comment,
    }),
  ],
);

function sedationSelectionTable(name: string) {
  return pgTable(
    name,
    {
      epicrisisId: uuid().notNull(),
      optionId: uuid().notNull(),
      optionLabel: text().notNull(),
      createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [
      primaryKey({
        name: `${name}_pk`,
        columns: [table.epicrisisId, table.optionId],
      }),
      foreignKey({
        name: `${name}_epicrisis_fk`,
        columns: [table.epicrisisId],
        foreignColumns: [epicrises.id],
      }),
    ],
  );
}

export const epicrisisSedationMedications = sedationSelectionTable(
  "epicrisis_sedation_medications",
);

export const epicrisisSedationReasons = sedationSelectionTable(
  "epicrisis_sedation_reasons",
);
