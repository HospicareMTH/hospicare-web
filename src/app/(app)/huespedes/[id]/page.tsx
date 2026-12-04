import type { Metadata } from "next";

import { loadFolderPrintOptionsAction } from "@/modules/clinical-folder";
import { GuestDailyEvolutions } from "@/modules/daily-evolutions";
import { GuestEpicrisis } from "@/modules/epicrises";
import { GuestEvaluations } from "@/modules/evaluations";
import { GuestScreen } from "@/modules/guests";
import { GuestMedicalOrders } from "@/modules/medical-orders";

export const metadata: Metadata = {
  title: "Huésped",
  description:
    "Ficha de un huésped con su internación, evolución diaria, indicaciones y evaluaciones.",
  robots: { index: false, follow: false },
};

export default function GuestPage({
  params,
  searchParams,
}: PageProps<"/huespedes/[id]">) {
  return (
    <GuestScreen
      params={params}
      searchParams={searchParams}
      renderDailyEvolutions={(guest) => <GuestDailyEvolutions guest={guest} />}
      renderMedicalOrders={(guest) => <GuestMedicalOrders guest={guest} />}
      renderEvaluations={(guest) => <GuestEvaluations guest={guest} />}
      renderEpicrisis={(guest) => (
        <GuestEpicrisis guestId={guest.id} isGuestAnnulled={guest.isAnnulled} />
      )}
      loadFolderPrintOptions={loadFolderPrintOptionsAction}
    />
  );
}
