import { describeRecordAuthor } from "@/components/shared/record-author";
import { formatDateTime, formatIsoDate } from "@/platform/dates";
import { formatDni } from "@/platform/dni";

import type { GuestView } from "./service";

// RF-DOC-03: la ficha y la carpeta muestran los mismos rótulos y valores.
export type GuestItem<Value = string> = {
  label: string;
  value: Value | string;
  isWide?: boolean;
};

export const GUEST_DETAIL_SECTION_LABELS = {
  personal: "Datos personales",
  hospitalization: "Internación",
} as const;

export function buildGuestPersonalItems(guest: GuestView): GuestItem[] {
  return [
    { label: "Nombre", value: guest.firstName },
    { label: "Apellido", value: guest.lastName },
    { label: "Fecha de nacimiento", value: formatIsoDate(guest.birthDate) },
    { label: "DNI", value: formatDni(guest.dni) },
    { label: "Dirección", value: guest.address },
    { label: "Obra social", value: guest.healthInsuranceLabel ?? "" },
    {
      label: "Número de afiliado",
      value: guest.healthInsuranceMemberNumber ?? "",
    },
  ];
}

// La ficha muestra el origen con un enlace a la entrevista; la carpeta, como texto.
export function buildGuestHospitalizationItems<OriginValue>(
  guest: GuestView,
  originValue: OriginValue,
): GuestItem<OriginValue>[] {
  return [
    {
      label: "Fecha de internación",
      value: formatIsoDate(guest.hospitalizationDate),
    },
    { label: "Origen", value: originValue },
    {
      label: "Motivos de internación",
      value: guest.hospitalizationReasonLabels.join(", "),
      isWide: true,
    },
    {
      label: "Otro motivo de internación",
      value: guest.otherHospitalizationReason ?? "",
      isWide: true,
    },
    {
      label: "Síntomas no controlados",
      value: guest.uncontrolledSymptomLabels.join(", "),
      isWide: true,
    },
  ];
}

function describeRecordEvent(
  occurredAt: Date,
  actorName: string | null,
): string {
  return `${formatDateTime(occurredAt)} por ${describeRecordAuthor(actorName)}`;
}

export function buildGuestRecordItems(guest: GuestView): GuestItem[] {
  const items: GuestItem[] = [
    {
      label: "Creado",
      value: describeRecordEvent(guest.createdAt, guest.createdByName),
    },
  ];
  if (guest.updatedAt.getTime() !== guest.createdAt.getTime()) {
    items.push({
      label: "Última modificación",
      value: describeRecordEvent(guest.updatedAt, guest.updatedByName),
    });
  }
  if (guest.annulment) {
    items.push({
      label: "Anulado",
      value: `${describeRecordEvent(guest.annulment.annulledAt, guest.annulment.annulledByName)}. Motivo: ${guest.annulment.reason}`,
      isWide: true,
    });
  }
  return items;
}
