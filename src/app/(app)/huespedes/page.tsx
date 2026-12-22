import type { Metadata } from "next";

import { GUESTS_DESTINATION } from "@/components/shared/navigation";
import { SectionSheet } from "@/components/shared/section-sheet";
import { loadFolderPrintOptionsAction } from "@/modules/clinical-folder";
import { GuestsScreen } from "@/modules/guests";

export const metadata: Metadata = {
  title: "Internaciones",
  description:
    "Personas internadas en el hospice, con su número de historia clínica.",
  robots: { index: false, follow: false },
};

export default function GuestsPage({ searchParams }: PageProps<"/huespedes">) {
  return (
    <SectionSheet destination={GUESTS_DESTINATION}>
      <GuestsScreen
        searchParams={searchParams}
        loadFolderPrintOptions={loadFolderPrintOptionsAction}
      />
    </SectionSheet>
  );
}
