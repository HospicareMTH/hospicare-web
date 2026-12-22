"use client";

import { AnnulmentDialog } from "@/components/shared/annulment-dialog";

import { annulEpicrisisAction } from "../actions";

export type EpicrisisToAnnul = { id: string; guestFullName: string };

export function AnnulEpicrisisDialog({
  epicrisis,
  onClose,
}: {
  epicrisis: EpicrisisToAnnul;
  onClose: () => void;
}) {
  return (
    <AnnulmentDialog
      title={`Anular la epicrisis de ${epicrisis.guestFullName}`}
      description="El registro del huésped se vuelve a abrir: se van a poder cambiar sus datos, su admisión, sus evaluaciones, sus evoluciones, sus indicaciones y sus reuniones de equipo, y emitir otra epicrisis. La epicrisis no se borra: sigue en el listado como anulada, y quedan registrados quién la anuló, cuándo y el motivo. No se puede deshacer."
      submitLabel="Anular epicrisis"
      successMessage="Epicrisis anulada."
      annul={(input) => annulEpicrisisAction(epicrisis.id, input)}
      onClose={onClose}
    />
  );
}
