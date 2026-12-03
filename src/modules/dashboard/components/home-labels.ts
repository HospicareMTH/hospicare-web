import {
  ClipboardPenLineIcon,
  MedicineBottle01Icon,
  NoteEditIcon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";

import type { WeeklyActivityKind } from "../service";
import type { HomeBlock, WeeklyActivityView } from "../tables";

export const HOME_BLOCK_LABELS: Record<HomeBlock, string> = {
  weekly_activity: "Actividad de la semana",
  guests_in_care: "Huéspedes internados",
  pending_interviews: "Entrevistas a decidir",
};

export const WEEKLY_ACTIVITY_VIEW_LABELS: Record<WeeklyActivityView, string> = {
  numbers: "Números",
  chart: "Gráfico",
};

export const WEEKLY_ACTIVITY_KINDS: Record<
  WeeklyActivityKind,
  { label: string; icon: IconSvgElement; chartColor: string }
> = {
  dailyEvolutions: {
    label: "Evoluciones",
    icon: NoteEditIcon,
    chartColor: "var(--chart-1)",
  },
  medicalOrders: {
    label: "Indicaciones",
    icon: MedicineBottle01Icon,
    chartColor: "var(--chart-2)",
  },
  admissionInterviews: {
    label: "Entrevistas",
    icon: ClipboardPenLineIcon,
    chartColor: "var(--chart-3)",
  },
};
