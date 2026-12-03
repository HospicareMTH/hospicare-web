import type { Metadata } from "next";

import { REPORTS_DESTINATION } from "@/components/shared/navigation";
import { SectionSheet } from "@/components/shared/section-sheet";
import { ReportsScreen } from "@/modules/dashboard";

export const metadata: Metadata = {
  title: "Reportes",
  description: "Reportes operativos del Hospice Madre Teresa.",
  robots: { index: false, follow: false },
};

export default function ReportsPage() {
  return (
    <SectionSheet destination={REPORTS_DESTINATION}>
      <ReportsScreen />
    </SectionSheet>
  );
}
