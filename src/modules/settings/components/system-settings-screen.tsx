import { Suspense } from "react";

import { LoadingStatus } from "@/components/shared/loading-status";
import { hasPermission, requirePermission } from "@/modules/access";
import { formatDateTime } from "@/platform/dates";

import {
  updateDailyEvolutionEditWindowAction,
  updateEpicrisisEditWindowAction,
} from "../actions";
import {
  getClinicalRecordNumberSetting,
  getEditWindowSetting,
  type SettingModification,
} from "../service";
import {
  DAILY_EVOLUTION_EDIT_WINDOW_KEY,
  EPICRISIS_EDIT_WINDOW_KEY,
} from "../tables";
import { ClinicalRecordNumberForm } from "./clinical-record-number-form";
import { EditWindowForm } from "./edit-window-form";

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
  const [clinicalRecordNumber, epicrisisEditWindow, dailyEvolutionEditWindow] =
    await Promise.all([
      getClinicalRecordNumberSetting(),
      getEditWindowSetting(EPICRISIS_EDIT_WINDOW_KEY),
      getEditWindowSetting(DAILY_EVOLUTION_EDIT_WINDOW_KEY),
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
