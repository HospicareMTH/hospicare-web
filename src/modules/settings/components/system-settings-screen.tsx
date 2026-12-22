import { HugeiconsIcon } from "@hugeicons/react";
import { type ReactNode, Suspense } from "react";

import { LoadingStatus } from "@/components/shared/loading-status";
import {
  EPICRISES_DESTINATION,
  GUESTS_DESTINATION,
  type NavigationDestination,
  SECTION_ICON_CLASS_NAMES,
} from "@/components/shared/navigation";
import { SectionScope } from "@/components/shared/section-scope";
import { cn } from "@/lib/utils";
import { hasPermission, requirePermission } from "@/modules/access";
import { formatDateTime } from "@/platform/dates";

import {
  updateDailyEvolutionEditWindowAction,
  updateEpicrisisEditWindowAction,
  updateMedicalOrderEditWindowAction,
  updateTeamMeetingEditWindowAction,
} from "../actions";
import {
  getClinicalRecordNumberSetting,
  getEditWindowSetting,
  getMedicalOrderTemplateSetting,
  type SettingModification,
} from "../service";
import {
  DAILY_EVOLUTION_EDIT_WINDOW_KEY,
  EPICRISIS_EDIT_WINDOW_KEY,
  MEDICAL_ORDER_EDIT_WINDOW_KEY,
  TEAM_MEETING_EDIT_WINDOW_KEY,
} from "../tables";
import { ClinicalRecordNumberForm } from "./clinical-record-number-form";
import { EditWindowForm } from "./edit-window-form";
import { MedicalOrderTemplateForm } from "./medical-order-template-form";

function LastModification({
  modification,
}: {
  modification: SettingModification | null;
}) {
  if (!modification) {
    return null;
  }
  return (
    <p className="text-sm text-muted-foreground">
      Última modificación: {modification.modifiedByName},{" "}
      {formatDateTime(modification.modifiedAt)}
    </p>
  );
}

// RNF-27: cada ajuste lleva el color de la sección a la que pertenece.
function SettingsSection({
  id,
  title,
  destination,
  isFirst = false,
  children,
}: {
  id: string;
  title: string;
  destination: NavigationDestination;
  isFirst?: boolean;
  children: ReactNode;
}) {
  const titleId = `${id}-title`;
  return (
    <SectionScope
      color={destination.color}
      className={cn(!isFirst && "border-t pt-8")}
    >
      <section aria-labelledby={titleId} className="flex flex-col gap-4">
        <h2
          id={titleId}
          className="flex items-center gap-2 text-lg font-semibold"
        >
          <HugeiconsIcon
            icon={destination.icon}
            aria-hidden="true"
            className={cn(
              "size-5 shrink-0",
              destination.color && SECTION_ICON_CLASS_NAMES[destination.color],
            )}
          />
          {title}
        </h2>
        {children}
      </section>
    </SectionScope>
  );
}

async function SystemSettingsContent() {
  const { access } = await requirePermission("admin.system_settings.view");
  const canUpdate = hasPermission(access, "admin.system_settings.update");
  const [
    clinicalRecordNumber,
    epicrisisEditWindow,
    dailyEvolutionEditWindow,
    medicalOrderEditWindow,
    medicalOrderTemplate,
    teamMeetingEditWindow,
  ] = await Promise.all([
    getClinicalRecordNumberSetting(),
    getEditWindowSetting(EPICRISIS_EDIT_WINDOW_KEY),
    getEditWindowSetting(DAILY_EVOLUTION_EDIT_WINDOW_KEY),
    getEditWindowSetting(MEDICAL_ORDER_EDIT_WINDOW_KEY),
    getMedicalOrderTemplateSetting(),
    getEditWindowSetting(TEAM_MEETING_EDIT_WINDOW_KEY),
  ]);

  return (
    <div className="flex flex-col gap-10">
      <SettingsSection
        id="clinical-record-number"
        title="Número de historia clínica"
        destination={GUESTS_DESTINATION}
        isFirst
      >
        <ClinicalRecordNumberForm
          lastAssignedNumber={clinicalRecordNumber.lastAssignedNumber}
          canUpdate={canUpdate}
        />
        <LastModification
          modification={clinicalRecordNumber.lastModification}
        />
      </SettingsSection>
      <SettingsSection
        id="epicrisis-edit-window"
        title="Ventana de edición de epicrisis"
        destination={EPICRISES_DESTINATION}
      >
        <p className="max-w-prose text-base text-muted-foreground">
          Cuánto tiempo después de emitirla se puede corregir o anular. Pasado
          ese tiempo queda firme y el registro del huésped sigue bloqueado. Vale
          para las epicrisis que se emitan desde ahora.
        </p>
        <EditWindowForm
          key={JSON.stringify(epicrisisEditWindow.window)}
          idPrefix="epicrisis-edit-window"
          formLabel="Cambiar la ventana de edición de epicrisis"
          saveAction={updateEpicrisisEditWindowAction}
          editWindow={epicrisisEditWindow.window}
          canUpdate={canUpdate}
        />
        <LastModification modification={epicrisisEditWindow.lastModification} />
      </SettingsSection>
      <SettingsSection
        id="daily-evolution-edit-window"
        title="Ventana de edición de evoluciones diarias"
        destination={GUESTS_DESTINATION}
      >
        <p className="max-w-prose text-base text-muted-foreground">
          Cuánto tiempo después de registrarla su autor puede corregirla o
          anularla. Vale para las evoluciones que se registren desde ahora.
        </p>
        <EditWindowForm
          key={JSON.stringify(dailyEvolutionEditWindow.window)}
          idPrefix="daily-evolution-edit-window"
          formLabel="Cambiar la ventana de edición de evoluciones diarias"
          saveAction={updateDailyEvolutionEditWindowAction}
          editWindow={dailyEvolutionEditWindow.window}
          canUpdate={canUpdate}
        />
        <LastModification
          modification={dailyEvolutionEditWindow.lastModification}
        />
      </SettingsSection>
      <SettingsSection
        id="medical-order-edit-window"
        title="Ventana de edición de indicaciones"
        destination={GUESTS_DESTINATION}
      >
        <p className="max-w-prose text-base text-muted-foreground">
          Cuánto tiempo después de registrarla su autor puede corregirla o
          anularla. Vale para las indicaciones que se registren desde ahora.
        </p>
        <EditWindowForm
          key={JSON.stringify(medicalOrderEditWindow.window)}
          idPrefix="medical-order-edit-window"
          formLabel="Cambiar la ventana de edición de indicaciones"
          saveAction={updateMedicalOrderEditWindowAction}
          editWindow={medicalOrderEditWindow.window}
          canUpdate={canUpdate}
        />
        <LastModification
          modification={medicalOrderEditWindow.lastModification}
        />
      </SettingsSection>
      <SettingsSection
        id="medical-order-template"
        title="Plantilla de indicaciones"
        destination={GUESTS_DESTINATION}
      >
        <p className="max-w-prose text-base text-muted-foreground">
          Es el texto con el que empieza cada indicación nueva. Quien la
          registra lo ajusta y lo completa para el huésped. Los cambios valen
          para las indicaciones que se registren desde ahora: las ya registradas
          conservan su texto.
        </p>
        <MedicalOrderTemplateForm
          key={medicalOrderTemplate.version}
          template={medicalOrderTemplate.template}
          version={medicalOrderTemplate.version}
          canUpdate={canUpdate}
        />
        <LastModification
          modification={medicalOrderTemplate.lastModification}
        />
      </SettingsSection>
      <SettingsSection
        id="team-meeting-edit-window"
        title="Ventana de edición de reuniones de equipo"
        destination={GUESTS_DESTINATION}
      >
        <p className="max-w-prose text-base text-muted-foreground">
          Cuánto tiempo después de registrarla su autor puede corregirla o
          anularla. Vale para las reuniones que se registren desde ahora.
        </p>
        <EditWindowForm
          key={JSON.stringify(teamMeetingEditWindow.window)}
          idPrefix="team-meeting-edit-window"
          formLabel="Cambiar la ventana de edición de reuniones de equipo"
          saveAction={updateTeamMeetingEditWindowAction}
          editWindow={teamMeetingEditWindow.window}
          canUpdate={canUpdate}
        />
        <LastModification
          modification={teamMeetingEditWindow.lastModification}
        />
      </SettingsSection>
    </div>
  );
}

export function SystemSettingsScreen() {
  return (
    <Suspense fallback={<LoadingStatus label="Cargando configuración…" />}>
      <SystemSettingsContent />
    </Suspense>
  );
}
