import type { Metadata } from "next";

import { EditEpicrisisScreen } from "@/modules/epicrises";

export const metadata: Metadata = {
  title: "Editar epicrisis",
  description: "Corrección de una epicrisis dentro de su plazo de edición.",
  robots: { index: false, follow: false },
};

export default function EditEpicrisisPage({
  params,
}: PageProps<"/epicrisis/[id]/editar">) {
  return <EditEpicrisisScreen params={params} />;
}
