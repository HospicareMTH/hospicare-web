import {
  Analytics01Icon,
  BedSingle01Icon,
  BookOpen01Icon,
  ClipboardPenLineIcon,
  FileValidationIcon,
  Home01Icon,
  UserCircleIcon,
  UserShield01Icon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";

export type SectionColor = "blue" | "green" | "ochre" | "plum";

export type NavigationDestination = {
  label: string;
  href: string;
  icon: IconSvgElement;
  color: SectionColor | null;
  isInMobileBar: boolean;
  requiredPermissions: string[];
};

export const HOME_DESTINATION: NavigationDestination = {
  label: "Inicio",
  href: "/",
  icon: Home01Icon,
  color: "blue",
  isInMobileBar: true,
  requiredPermissions: [],
};

export const ADMISSIONS_DESTINATION: NavigationDestination = {
  label: "Admisiones",
  href: "/admisiones",
  icon: ClipboardPenLineIcon,
  color: "green",
  isInMobileBar: true,
  requiredPermissions: ["admissions.interviews.view"],
};

export const GUESTS_DESTINATION: NavigationDestination = {
  label: "Huéspedes",
  href: "/huespedes",
  icon: BedSingle01Icon,
  color: "ochre",
  isInMobileBar: true,
  requiredPermissions: ["guests.records.view"],
};

export const EPICRISES_DESTINATION: NavigationDestination = {
  label: "Epicrisis",
  href: "/epicrisis",
  icon: FileValidationIcon,
  color: "plum",
  isInMobileBar: true,
  requiredPermissions: ["epicrises.records.view"],
};

export const REPORTS_DESTINATION: NavigationDestination = {
  label: "Reportes",
  href: "/reportes",
  icon: Analytics01Icon,
  color: null,
  isInMobileBar: false,
  requiredPermissions: [
    "dashboard.general_operation.view",
    "dashboard.admissions.view",
    "dashboard.guests.view",
    "dashboard.epicrises.view",
    "dashboard.clinical_follow_up.view",
    "dashboard.data_quality.view",
    "dashboard.accesses.view",
  ],
};

export const ADMINISTRATION_DESTINATION: NavigationDestination = {
  label: "Administración",
  href: "/admin",
  icon: UserShield01Icon,
  color: null,
  isInMobileBar: false,
  requiredPermissions: [
    "admin.roles.view",
    "admin.users.view",
    "admin.invitations.view",
    "admin.relationship_types.view",
    "admin.healthcare_professionals.view",
    "admin.health_insurance_providers.view",
    "admin.information_awareness_options.view",
    "admin.religion_options.view",
    "admin.ecog_score_options.view",
    "admin.oncological_treatment_options.view",
    "admin.metastasis_location_options.view",
    "admin.surgery_options.view",
    "admin.guest_clinical_catalog_options.view",
    "admin.system_settings.view",
    "admin.logs.view",
  ],
};

export const DOCUMENTATION_DESTINATION: NavigationDestination = {
  label: "Documentación",
  href: "/documentacion",
  icon: BookOpen01Icon,
  color: null,
  isInMobileBar: false,
  requiredPermissions: ["documentation.app.view"],
};

export const ACCOUNT_DESTINATION: NavigationDestination = {
  label: "Mi cuenta",
  href: "/usuario",
  icon: UserCircleIcon,
  color: null,
  isInMobileBar: false,
  requiredPermissions: [],
};

export const NAVIGATION_DESTINATIONS: NavigationDestination[] = [
  HOME_DESTINATION,
  ADMISSIONS_DESTINATION,
  GUESTS_DESTINATION,
  EPICRISES_DESTINATION,
  REPORTS_DESTINATION,
  ADMINISTRATION_DESTINATION,
  DOCUMENTATION_DESTINATION,
  ACCOUNT_DESTINATION,
];

export const SECTION_ICON_CLASS_NAMES: Record<SectionColor, string> = {
  blue: "text-section-blue",
  green: "text-section-green",
  ochre: "text-section-ochre",
  plum: "text-section-plum",
};

export const NEUTRAL_ICON_CLASS_NAME = "text-sidebar-foreground";

export function isCurrentDestination(
  destination: NavigationDestination,
  pathname: string,
) {
  if (destination.href === "/") {
    return pathname === "/";
  }
  return (
    pathname === destination.href || pathname.startsWith(`${destination.href}/`)
  );
}
