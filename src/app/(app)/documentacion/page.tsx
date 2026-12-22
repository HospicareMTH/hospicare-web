import type { Metadata } from "next";

import { ManualHome } from "@/modules/help";

export const metadata: Metadata = {
  title: "Manual de uso",
  description: "Qué hace cada función de Hospicare y cómo se usa.",
  robots: { index: false, follow: false },
};

export default function DocumentationPage() {
  return <ManualHome />;
}
