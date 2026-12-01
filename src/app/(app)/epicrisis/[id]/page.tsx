import type { Metadata } from "next";

import { EpicrisisScreen } from "@/modules/epicrises";

export const metadata: Metadata = {
  title: "Detalle de la epicrisis",
  description: "Documento de cierre de un huésped, con su estado y sus datos.",
  robots: { index: false, follow: false },
};

export default function EpicrisisPage({
  params,
}: PageProps<"/epicrisis/[id]">) {
  return <EpicrisisScreen params={params} />;
}
