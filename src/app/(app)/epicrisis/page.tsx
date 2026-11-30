import type { Metadata } from "next";

import { EPICRISES_DESTINATION } from "@/components/shared/navigation";
import { SectionSheet } from "@/components/shared/section-sheet";
import { EpicrisesScreen } from "@/modules/epicrises";

export const metadata: Metadata = {
  title: "Epicrisis",
  description:
    "Documentos de cierre de cada huésped, por alta o fallecimiento, con su estado.",
  robots: { index: false, follow: false },
};

export default function EpicrisesPage({
  searchParams,
}: PageProps<"/epicrisis">) {
  return (
    <SectionSheet destination={EPICRISES_DESTINATION}>
      <EpicrisesScreen searchParams={searchParams} />
    </SectionSheet>
  );
}
