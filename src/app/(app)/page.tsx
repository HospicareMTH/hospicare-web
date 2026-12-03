import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingStatus } from "@/components/shared/loading-status";
import { HOME_DESTINATION } from "@/components/shared/navigation";
import { SectionSheet } from "@/components/shared/section-sheet";
import { EmailVerificationNotice } from "@/modules/access";
import { HomeScreen } from "@/modules/dashboard";

export const metadata: Metadata = {
  title: "Inicio",
  description:
    "Actividad de la semana, huéspedes internados y entrevistas a decidir.",
  robots: { index: false, follow: false },
};

export default function HomePage() {
  return (
    <SectionSheet destination={HOME_DESTINATION}>
      <EmailVerificationNotice />
      <Suspense fallback={<LoadingStatus label="Cargando el inicio…" />}>
        <HomeScreen />
      </Suspense>
    </SectionSheet>
  );
}
