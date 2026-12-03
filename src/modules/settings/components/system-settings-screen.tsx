import { Suspense } from "react";

import { LoadingStatus } from "@/components/shared/loading-status";
import { hasPermission, requirePermission } from "@/modules/access";
import { formatDateTime } from "@/platform/dates";

import {
  updateDailyEvolutionEditWindowAction,
  updateEpicrisisEditWindowAction,
  updateMedicalOrderEditWindowAction,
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

async function SystemSettingsContent() {
  const { access } = await requirePermission("admin.system_settings.view");
  const canUpdate = hasPermission(access, "admin.system_settings.update");
  const [
    clinicalRecordNumber,
    epicrisisEditWindow,
    dailyEvolutionEditWindow,
    medicalOrderEditWindow,
    medicalOrderTemplate,
  ] = await Promise.all([
    getClinicalRecordNumberSetting(),
    getEditWindowSetting(EPICRISIS_EDIT_WINDOW_KEY),
    getEditWindowSetting(DAILY_EVOLUTION_EDIT_WINDOW_KEY),
    getEditWindowSetting(MEDICAL_ORDER_EDIT_WINDOW_KEY),
    getMedicalOrderTemplateSetting(),
  ]);

  return (
    <div className="flex flex-col gap-10">
      <section
        aria-labelledby="clinical-record-number-title"
        className="flex flex-col gap-4"
      >
        <h2 id="clinical-record-number-title" className="text-lg font-semibold">
          Número de historia clínica
        </h2>
        <ClinicalRecordNumberForm
          lastAssignedNumber={clinicalRecordNumber.lastAssignedNumber}
          canUpdate={canUpdate}
        />
        <LastModification
          modification={clinicalRecordNumber.lastModification}
        />
      </section>
      <section
        aria-labelledby="epicrisis-edit-window-title"
        className="flex flex-col gap-4 border-t pt-8"
      >
        <h2 id="epicrisis-edit-window-title" className="text-lg font-semibold">
          Ventana de edición de epicrisis
        </h2>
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
      </section>
      <section
        aria-labelledby="daily-evolution-edit-window-title"
        className="flex flex-col gap-4 border-t pt-8"
      >
        <h2
          id="daily-evolution-edit-window-title"
          className="text-lg font-semibold"
        >
          Ventana de edición de evoluciones diarias
        </h2>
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
      </section>
      <section
        aria-labelledby="medical-order-edit-window-title"
        className="flex flex-col gap-4 border-t pt-8"
      >
        <h2
          id="medical-order-edit-window-title"
          className="text-lg font-semibold"
        >
          Ventana de edición de indicaciones
        </h2>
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
      </section>
      <section
        aria-labelledby="medical-order-template-title"
        className="flex flex-col gap-4 border-t pt-8"
      >
        <h2 id="medical-order-template-title" className="text-lg font-semibold">
          Plantilla de indicaciones
        </h2>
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
      </section>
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
