import type { Metadata } from "next";

import { NewEpicrisisScreen } from "@/modules/epicrises";

export const metadata: Metadata = {
  title: "Emitir epicrisis",
  description: "Emisión de la epicrisis de cierre de un huésped.",
  robots: { index: false, follow: false },
};

export default function NewEpicrisisPage({
  searchParams,
}: PageProps<"/epicrisis/nueva">) {
  return <NewEpicrisisScreen searchParams={searchParams} />;
}
