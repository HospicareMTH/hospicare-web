import type { Metadata } from "next";

import { PhysicalEvaluationAttachmentsSection } from "@/modules/attachments";
import { EditPhysicalEvaluationScreen } from "@/modules/evaluations";

export const metadata: Metadata = {
  title: "Modificar evaluación física de ingreso",
  description:
    "Corrección de la escala de síntomas y la evaluación de ingreso de enfermería de un huésped.",
  robots: { index: false, follow: false },
};

export default function EditPhysicalEvaluationPage({
  params,
}: PageProps<"/huespedes/[id]/evaluacion-fisica/editar">) {
  return (
    <EditPhysicalEvaluationScreen
      params={params}
      renderAttachments={(slot) => (
        <PhysicalEvaluationAttachmentsSection {...slot} />
      )}
    />
  );
}
