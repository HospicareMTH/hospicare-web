"use client";

import { FileValidationIcon } from "@hugeicons/core-free-icons";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmActionDialog } from "@/components/shared/confirm-action-dialog";
import { DetailList } from "@/components/shared/detail-list";
import {
  ChoiceField,
  type ChoiceOption,
  DateInputField,
  INVALID_SECTIONED_FORM_MESSAGE,
  TextField,
  YesNoField,
} from "@/components/shared/form-fields";
import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { runAction } from "@/components/shared/run-action";
import { SectionTabPanel, SectionTabs } from "@/components/shared/section-tabs";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { CatalogOptionField } from "@/modules/catalogs/components";
import {
  computeAgeOn,
  countDaysBetween,
  formatIsoDate,
} from "@/platform/dates";
import { formatDni } from "@/platform/dni";

import { issueEpicrisisAction, updateEpicrisisAction } from "../actions";
import {
  ADMINISTRATION_ROUTE_LABELS,
  buildEpicrisisPath,
  DEATH_PLACE_LABELS,
  DIAGNOSIS_AWARENESS_LABELS,
  EPICRISES_PATH,
  EPICRISIS_REASON_LABELS,
  type EpicrisisField,
  type EpicrisisInput,
} from "../schemas";
import type {
  EpicrisisEditForm,
  EpicrisisIssuanceForm,
  EpicrisisViewForm,
  IssueEpicrisisResult,
} from "../service";
import {
  ADMINISTRATION_ROUTES,
  DEATH_PLACES,
  DIAGNOSIS_AWARENESS_LEVELS,
  EPICRISIS_LONG_TEXT_MAX_LENGTH,
  EPICRISIS_REASONS,
  EPICRISIS_SHORT_TEXT_MAX_LENGTH,
} from "../tables";
import {
  EPICRISIS_FORM_SECTION_IDS,
  EPICRISIS_SECTION_FIELDS,
  EPICRISIS_SECTION_LABELS,
  EPICRISIS_SECTIONS_LABEL,
  type EpicrisisFormSectionId,
} from "./epicrisis-sections";

type FieldErrors = Partial<Record<string, string[]>>;

type TextFieldName = Extract<
  EpicrisisField,
  | "deathPlaceDetail"
  | "oncologicalDisease"
  | "metastasis"
  | "nonOncologicalDisease"
  | "specialist"
  | "coordinator"
  | "spiritualAssistant"
  | "psychologicalAssistant"
  | "opioidType"
  | "opioidDemo"
  | "permanentNursingTime"
  | "sedationReasonOtherDetail"
  | "comment"
>;

type YesNoFieldName = Extract<
  EpicrisisField,
  | "hasLostFollowUp"
  | "hasConsultation"
  | "hasMultifamilyMeetings"
  | "hasFamilyMeeting"
  | "hasSpiritualAssistance"
  | "hasPsychologicalAssistance"
  | "hasOpioidTreatment"
  | "hasMedicalEmergency"
  | "hasHomeNursing"
  | "hasFamilyCare"
  | "hasPermanentNursing"
  | "hasOxygen"
  | "hasSecretionAspiration"
  | "hasOrthopedicBed"
  | "hasAirMattress"
  | "hasSedation"
>;

const FORM_ID_PREFIX = "epicrisis";
const FIELD_GROUP_CLASS_NAME =
  "grid gap-x-4 gap-y-6 md:grid-cols-2 xl:grid-cols-3";
const WIDE_FIELD_CLASS_NAME = "md:col-span-full";
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function toChoiceOptions<Value extends string>(
  values: readonly Value[],
  labels: Record<Value, string>,
): ChoiceOption[] {
  return values.map((value) => ({ value, label: labels[value] }));
}

const REASON_OPTIONS = toChoiceOptions(
  EPICRISIS_REASONS,
  EPICRISIS_REASON_LABELS,
);
const DEATH_PLACE_OPTIONS = toChoiceOptions(DEATH_PLACES, DEATH_PLACE_LABELS);
const DIAGNOSIS_AWARENESS_OPTIONS = toChoiceOptions(
  DIAGNOSIS_AWARENESS_LEVELS,
  DIAGNOSIS_AWARENESS_LABELS,
);
const ROUTE_OPTIONS = toChoiceOptions(
  ADMINISTRATION_ROUTES,
  ADMINISTRATION_ROUTE_LABELS,
);

// Una opción que no está en la lista queda como "sin elegir"; el servidor vuelve a validar.
function toChoice<Value extends string>(
  values: readonly Value[],
  candidate: string,
): Value | "" {
  return values.find((value) => value === candidate) ?? "";
}

function hasSectionErrors(
  sectionId: EpicrisisFormSectionId,
  fieldErrors: FieldErrors,
): boolean {
  return EPICRISIS_SECTION_FIELDS[sectionId].some(
    (field) => fieldErrors[field],
  );
}

function describeAge(birthDate: string, careEndDate: string): string {
  if (!ISO_DATE_PATTERN.test(careEndDate)) {
    return "";
  }
  const age = computeAgeOn(birthDate, careEndDate);
  return `${age} ${age === 1 ? "año" : "años"}`;
}

// RF-EPI-05: con una fecha incompleta o el fin antes del inicio no hay cuenta que mostrar; el servidor marca el error.
function describeFollowUpDays(
  careStartDate: string,
  careEndDate: string,
): string {
  if (
    !ISO_DATE_PATTERN.test(careStartDate) ||
    !ISO_DATE_PATTERN.test(careEndDate) ||
    careEndDate < careStartDate
  ) {
    return "";
  }
  const days = countDaysBetween(careStartDate, careEndDate);
  return `${days} ${days === 1 ? "día" : "días"}`;
}

function describeEditWindowConsequence(form: EpicrisisIssuanceForm): string {
  if (form.editWindow.mode === "immediate") {
    return "Queda firme apenas la emitas: no se va a poder corregir ni anular.";
  }
  return `Vas a poder corregirla o anularla durante ${form.editWindowLabel}.`;
}

function describeIssued(
  result: Extract<IssueEpicrisisResult, { status: "success" }>,
) {
  return result.wasIssued
    ? "Emitiste la epicrisis."
    : "Este huésped ya tenía una epicrisis activa: te mostramos esa.";
}

type EpicrisisFormMode =
  | { kind: "issue"; form: EpicrisisIssuanceForm }
  | { kind: "edit"; form: EpicrisisEditForm }
  | { kind: "view"; form: EpicrisisViewForm };

// Next conserva el estado de la pantalla al salir (Activity): volver a entrar o editar otra versión arranca de cero.
export function EpicrisisForm({ mode }: { mode: EpicrisisFormMode }) {
  const { bfcacheId } = useRouter();
  const contentKey =
    mode.kind === "issue" ? mode.form.guest.id : mode.form.version;
  return (
    <EpicrisisFormContent key={`${bfcacheId}-${contentKey}`} mode={mode} />
  );
}

function EpicrisisFormContent({ mode }: { mode: EpicrisisFormMode }) {
  const router = useRouter();
  const { form } = mode;
  const [epicrisis, setEpicrisis] = useState<EpicrisisInput>(
    form.initialEpicrisis,
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [activeSectionId, setActiveSectionId] =
    useState<EpicrisisFormSectionId>("closure");
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const { guest, catalogs } = form;
  const isReadOnly = mode.kind === "view";
  // Next deja la pantalla anterior oculta en la página: cada modo usa sus propios id.
  const idPrefix = `${FORM_ID_PREFIX}-${mode.kind}`;
  const isOtherReasonSelected =
    form.sedationReasonOtherOptionId !== null &&
    epicrisis.sedationReasonOptionIds.includes(
      form.sedationReasonOtherOptionId,
    );

  function update<Field extends EpicrisisField>(
    field: Field,
    value: EpicrisisInput[Field],
  ) {
    setEpicrisis((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  }

  function fieldProps(field: EpicrisisField) {
    return {
      id: `${idPrefix}-${field}`,
      errors: fieldErrors[field],
      isReadOnly,
    };
  }

  function textField(
    field: TextFieldName,
    label: string,
    options: { isRequired?: boolean; isLong?: boolean } = {},
  ) {
    return (
      <TextField
        {...fieldProps(field)}
        label={label}
        value={epicrisis[field]}
        onValueChange={(value) => update(field, value)}
        maxLength={
          options.isLong
            ? EPICRISIS_LONG_TEXT_MAX_LENGTH
            : EPICRISIS_SHORT_TEXT_MAX_LENGTH
        }
        isRequired={options.isRequired}
        isMultiline={options.isLong}
        className={options.isLong ? WIDE_FIELD_CLASS_NAME : undefined}
      />
    );
  }

  function yesNoField(field: YesNoFieldName, label: string) {
    return (
      <YesNoField
        {...fieldProps(field)}
        label={label}
        value={epicrisis[field]}
        onValueChange={(value) => update(field, value)}
      />
    );
  }

  function routeField(field: "opioidRoute" | "hydrationRoute", label: string) {
    return (
      <ChoiceField
        {...fieldProps(field)}
        label={label}
        options={ROUTE_OPTIONS}
        value={epicrisis[field]}
        onValueChange={(value) =>
          update(field, toChoice(ADMINISTRATION_ROUTES, value))
        }
        isRequired
        itemClassName="px-5"
      />
    );
  }

  function showErrors(nextFieldErrors: FieldErrors) {
    setFieldErrors(nextFieldErrors);
    const firstSectionWithErrors = EPICRISIS_FORM_SECTION_IDS.find(
      (sectionId) => hasSectionErrors(sectionId, nextFieldErrors),
    );
    if (firstSectionWithErrors) {
      setActiveSectionId(firstSectionWithErrors);
    }
    toast.error(INVALID_SECTIONED_FORM_MESSAGE);
  }

  async function issue(): Promise<IssueEpicrisisResult> {
    const result = await issueEpicrisisAction(guest.id, epicrisis);
    if (result.status === "invalid") {
      showErrors(result.fieldErrors);
    }
    if (result.status === "success") {
      router.push(buildEpicrisisPath(result.epicrisisId));
    }
    return result;
  }

  function saveChanges(edit: EpicrisisEditForm) {
    startSaving(async () => {
      const result = await runAction(
        () => updateEpicrisisAction(edit.epicrisisId, edit.version, epicrisis),
        "Guardaste los cambios de la epicrisis.",
      );
      if (result?.status === "invalid") {
        showErrors(result.fieldErrors);
      }
      if (result?.status === "success") {
        router.push(buildEpicrisisPath(edit.epicrisisId));
      }
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode.kind === "edit") {
      saveChanges(mode.form);
      return;
    }
    if (mode.kind === "issue") {
      setIsConfirming(true);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-8">
      <section aria-labelledby="epicrisis-guest-title">
        <h2 id="epicrisis-guest-title" className="sr-only">
          Huésped
        </h2>
        <DetailList
          items={[
            { label: "DNI", value: formatDni(guest.dni) },
            {
              label: "Fecha de nacimiento",
              value: formatIsoDate(guest.birthDate),
            },
            {
              label: "Edad al fin de atención",
              value: describeAge(guest.birthDate, epicrisis.careEndDate),
            },
            {
              label: "Días de seguimiento",
              value: describeFollowUpDays(
                epicrisis.careStartDate,
                epicrisis.careEndDate,
              ),
            },
          ]}
        />
      </section>

      <div className="flex flex-col gap-6">
        <SectionTabs
          idPrefix={idPrefix}
          label={EPICRISIS_SECTIONS_LABEL}
          tabs={EPICRISIS_FORM_SECTION_IDS.map((sectionId) => ({
            id: sectionId,
            label: EPICRISIS_SECTION_LABELS[sectionId],
            hasErrors: hasSectionErrors(sectionId, fieldErrors),
          }))}
          activeTabId={activeSectionId}
          onActiveTabChange={setActiveSectionId}
        />

        <SectionTabPanel
          idPrefix={idPrefix}
          tabId="closure"
          activeTabId={activeSectionId}
        >
          <FieldGroup className={FIELD_GROUP_CLASS_NAME}>
            <ChoiceField
              {...fieldProps("reason")}
              label="Motivo"
              options={REASON_OPTIONS}
              value={epicrisis.reason}
              onValueChange={(value) =>
                update("reason", toChoice(EPICRISIS_REASONS, value))
              }
              isRequired
              itemClassName="px-5"
            />
            {epicrisis.reason === "death" && (
              <ChoiceField
                {...fieldProps("deathPlace")}
                label="Lugar de fallecimiento"
                options={DEATH_PLACE_OPTIONS}
                value={epicrisis.deathPlace}
                onValueChange={(value) =>
                  update("deathPlace", toChoice(DEATH_PLACES, value))
                }
                isRequired
                groupClassName="flex-wrap"
                itemClassName="px-5"
              />
            )}
            {epicrisis.reason === "death" &&
              epicrisis.deathPlace === "other" &&
              textField("deathPlaceDetail", "Detalle del lugar", {
                isRequired: true,
              })}
            <DateInputField
              {...fieldProps("careStartDate")}
              label="Inicio de atención"
              value={epicrisis.careStartDate}
              onValueChange={(value) => update("careStartDate", value)}
              latestIsoDate={form.today}
            />
            <DateInputField
              {...fieldProps("careEndDate")}
              label="Fin de atención"
              value={epicrisis.careEndDate}
              onValueChange={(value) => update("careEndDate", value)}
              latestIsoDate={form.today}
            />
            <CatalogOptionField
              {...fieldProps("healthInsuranceOptionId")}
              label="Obra social"
              catalogField={catalogs.healthInsurance}
              selectionMode="single"
              value={
                epicrisis.healthInsuranceOptionId
                  ? [epicrisis.healthInsuranceOptionId]
                  : []
              }
              onValueChange={(selectedIds) =>
                update("healthInsuranceOptionId", selectedIds[0] ?? "")
              }
            />
          </FieldGroup>
        </SectionTabPanel>

        <SectionTabPanel
          idPrefix={idPrefix}
          tabId="diagnosis"
          activeTabId={activeSectionId}
        >
          <FieldGroup className={FIELD_GROUP_CLASS_NAME}>
            {textField("oncologicalDisease", "Enfermedad oncológica", {
              isLong: true,
            })}
            {textField("metastasis", "Metástasis", { isLong: true })}
            {textField("nonOncologicalDisease", "Enfermedad no oncológica", {
              isLong: true,
            })}
            <ChoiceField
              {...fieldProps("diagnosisAwareness")}
              label="Conocimiento del diagnóstico"
              options={DIAGNOSIS_AWARENESS_OPTIONS}
              value={epicrisis.diagnosisAwareness}
              onValueChange={(value) =>
                update(
                  "diagnosisAwareness",
                  toChoice(DIAGNOSIS_AWARENESS_LEVELS, value),
                )
              }
              isRequired
              className={WIDE_FIELD_CLASS_NAME}
              groupClassName="flex-wrap"
              itemClassName="px-4"
            />
            {yesNoField("hasLostFollowUp", "Pérdida de seguimiento")}
            {yesNoField("hasConsultation", "Interconsulta")}
            {epicrisis.hasConsultation &&
              textField("specialist", "Especialista", { isRequired: true })}
          </FieldGroup>
        </SectionTabPanel>

        <SectionTabPanel
          idPrefix={idPrefix}
          tabId="family"
          activeTabId={activeSectionId}
        >
          <FieldGroup className={FIELD_GROUP_CLASS_NAME}>
            {yesNoField("hasFamilyMeeting", "Reunión familiar")}
            {yesNoField("hasMultifamilyMeetings", "Reuniones multifamiliares")}
            {textField("coordinator", "Coordinador")}
            {yesNoField("hasSpiritualAssistance", "Asistencia espiritual")}
            {epicrisis.hasSpiritualAssistance &&
              textField(
                "spiritualAssistant",
                "Quién dio la asistencia espiritual",
                {
                  isRequired: true,
                },
              )}
            {yesNoField("hasPsychologicalAssistance", "Asistencia psicológica")}
            {epicrisis.hasPsychologicalAssistance &&
              textField(
                "psychologicalAssistant",
                "Quién dio la asistencia psicológica",
                { isRequired: true },
              )}
          </FieldGroup>
        </SectionTabPanel>

        <SectionTabPanel
          idPrefix={idPrefix}
          tabId="homeCare"
          activeTabId={activeSectionId}
        >
          <FieldGroup className={FIELD_GROUP_CLASS_NAME}>
            {yesNoField("hasOpioidTreatment", "Tratamiento opioide")}
            {epicrisis.hasOpioidTreatment && (
              <>
                {textField("opioidType", "Tipo de opioide", {
                  isRequired: true,
                })}
                {textField("opioidDemo", "DEMO", { isRequired: true })}
                {routeField("opioidRoute", "Vía del opioide")}
              </>
            )}
            {routeField("hydrationRoute", "Vía de hidratación")}
            {yesNoField("hasMedicalEmergency", "Emergencia médica")}
            {yesNoField("hasHomeNursing", "Enfermería domiciliaria")}
            {yesNoField("hasPermanentNursing", "Enfermería permanente")}
            {epicrisis.hasPermanentNursing &&
              textField(
                "permanentNursingTime",
                "Tiempo de enfermería permanente",
                {
                  isRequired: true,
                },
              )}
            {yesNoField("hasFamilyCare", "Cuidado familiar")}
            {yesNoField("hasOxygen", "Oxígeno")}
            {yesNoField("hasSecretionAspiration", "Aspiración de secreciones")}
            {yesNoField("hasOrthopedicBed", "Cama ortopédica")}
            {yesNoField("hasAirMattress", "Colchón de aire")}
          </FieldGroup>
        </SectionTabPanel>

        <SectionTabPanel
          idPrefix={idPrefix}
          tabId="sedation"
          activeTabId={activeSectionId}
        >
          <FieldGroup className={FIELD_GROUP_CLASS_NAME}>
            {yesNoField("hasSedation", "Sedación")}
            {epicrisis.hasSedation && (
              <>
                <CatalogOptionField
                  {...fieldProps("sedationMedicationOptionIds")}
                  label="Medicación"
                  catalogField={catalogs.sedationMedication}
                  selectionMode="multiple"
                  value={epicrisis.sedationMedicationOptionIds}
                  onValueChange={(selectedIds) =>
                    update("sedationMedicationOptionIds", selectedIds)
                  }
                  isRequired
                  className={WIDE_FIELD_CLASS_NAME}
                />
                <CatalogOptionField
                  {...fieldProps("sedationReasonOptionIds")}
                  label="Motivos"
                  catalogField={catalogs.sedationReason}
                  selectionMode="multiple"
                  value={epicrisis.sedationReasonOptionIds}
                  onValueChange={(selectedIds) =>
                    update("sedationReasonOptionIds", selectedIds)
                  }
                  isRequired
                  className={WIDE_FIELD_CLASS_NAME}
                />
                {isOtherReasonSelected &&
                  textField(
                    "sedationReasonOtherDetail",
                    "Detalle del otro motivo",
                    {
                      isRequired: true,
                    },
                  )}
              </>
            )}
            {textField("comment", "Comentario", { isLong: true })}
          </FieldGroup>
        </SectionTabPanel>
      </div>

      <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
        {mode.kind === "view" ? (
          <Button
            asChild
            variant="outline"
            className={DIALOG_BUTTON_CLASS_NAME}
          >
            <Link href={EPICRISES_PATH}>Volver a Epicrisis</Link>
          </Button>
        ) : (
          <>
            <Button
              asChild
              variant="outline"
              className={DIALOG_BUTTON_CLASS_NAME}
            >
              <Link
                href={
                  mode.kind === "edit"
                    ? buildEpicrisisPath(mode.form.epicrisisId)
                    : EPICRISES_PATH
                }
              >
                Cancelar
              </Link>
            </Button>
            <Button
              type="submit"
              disabled={isSaving}
              className={DIALOG_BUTTON_CLASS_NAME}
            >
              {mode.kind === "issue"
                ? "Emitir epicrisis"
                : isSaving
                  ? "Guardando…"
                  : "Guardar cambios"}
            </Button>
          </>
        )}
      </div>

      {mode.kind === "issue" && isConfirming && (
        <ConfirmActionDialog
          icon={FileValidationIcon}
          title={`¿Emitir la epicrisis de ${guest.fullName}?`}
          description={`El registro del huésped queda cerrado: no se van a poder cambiar sus datos, su admisión, sus evaluaciones, sus evoluciones, sus indicaciones ni sus reuniones de equipo. ${describeEditWindowConsequence(mode.form)}`}
          confirmLabel="Emitir epicrisis"
          pendingLabel="Emitiendo…"
          successMessage={describeIssued}
          isDestructive={false}
          action={issue}
          onClose={() => setIsConfirming(false)}
        />
      )}
    </form>
  );
}
