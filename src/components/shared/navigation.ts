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
  hasSectionTheme: boolean;
  isInMobileBar: boolean;
  requiredPermissions: string[];
};

export const HOME_DESTINATION: NavigationDestination = {
  label: "Inicio",
  href: "/",
  icon: Home01Icon,
  color: "blue",
  hasSectionTheme: false,
  isInMobileBar: true,
  requiredPermissions: [],
};

export const ADMISSIONS_DESTINATION: NavigationDestination = {
  label: "Admisiones",
  href: "/admisiones",
  icon: ClipboardPenLineIcon,
  color: "green",
  hasSectionTheme: true,
  isInMobileBar: true,
  requiredPermissions: ["admissions.interviews.view"],
};

export const GUESTS_DESTINATION: NavigationDestination = {
  label: "Internaciones",
  href: "/huespedes",
  icon: BedSingle01Icon,
  color: "ochre",
  hasSectionTheme: true,
  isInMobileBar: true,
  requiredPermissions: ["guests.records.view"],
};

export const EPICRISES_DESTINATION: NavigationDestination = {
  label: "Epicrisis",
  href: "/epicrisis",
  icon: FileValidationIcon,
  color: "plum",
  hasSectionTheme: true,
  isInMobileBar: true,
  requiredPermissions: ["epicrises.records.view"],
};

export const REPORTS_DESTINATION: NavigationDestination = {
  label: "Reportes",
  href: "/reportes",
  icon: Analytics01Icon,
  color: null,
  hasSectionTheme: false,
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
  hasSectionTheme: false,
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
  label: "Manual de uso",
  href: "/documentacion",
  icon: BookOpen01Icon,
  color: null,
  hasSectionTheme: false,
  isInMobileBar: false,
  requiredPermissions: ["documentation.app.view"],
};

export const ACCOUNT_DESTINATION: NavigationDestination = {
  label: "Mi cuenta",
  href: "/usuario",
  icon: UserCircleIcon,
  color: null,
  hasSectionTheme: false,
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

export const SECTION_SIDEBAR_ITEM_CLASS_NAMES: Record<SectionColor, string> = {
  blue: "text-section-blue hover:bg-section-blue/10 hover:text-section-blue data-active:bg-section-blue/15 data-active:text-section-blue group-data-[collapsible=icon]:data-active:bg-section-blue/20 group-data-[collapsible=icon]:data-active:ring-section-blue/40",
  green:
    "text-section-green hover:bg-section-green/10 hover:text-section-green data-active:bg-section-green/15 data-active:text-section-green group-data-[collapsible=icon]:data-active:bg-section-green/20 group-data-[collapsible=icon]:data-active:ring-section-green/40",
  ochre:
    "text-section-ochre hover:bg-section-ochre/10 hover:text-section-ochre data-active:bg-section-ochre/15 data-active:text-section-ochre group-data-[collapsible=icon]:data-active:bg-section-ochre/20 group-data-[collapsible=icon]:data-active:ring-section-ochre/40",
  plum: "text-section-plum hover:bg-section-plum/10 hover:text-section-plum data-active:bg-section-plum/15 data-active:text-section-plum group-data-[collapsible=icon]:data-active:bg-section-plum/20 group-data-[collapsible=icon]:data-active:ring-section-plum/40",
};

export const NEUTRAL_SIDEBAR_ITEM_CLASS_NAME =
  "data-active:bg-primary/10 data-active:text-primary group-data-[collapsible=icon]:data-active:bg-primary/20 group-data-[collapsible=icon]:data-active:ring-primary/40";

export const SECTION_MOBILE_ITEM_CLASS_NAMES: Record<SectionColor, string> = {
  blue: "text-section-blue group-hover:bg-section-blue/10 group-aria-[current=page]:bg-section-blue/15",
  green:
    "text-section-green group-hover:bg-section-green/10 group-aria-[current=page]:bg-section-green/15",
  ochre:
    "text-section-ochre group-hover:bg-section-ochre/10 group-aria-[current=page]:bg-section-ochre/15",
  plum: "text-section-plum group-hover:bg-section-plum/10 group-aria-[current=page]:bg-section-plum/15",
};

export const NEUTRAL_MOBILE_ITEM_CLASS_NAME =
  "group-hover:bg-sidebar-accent group-aria-[current=page]:bg-primary/10 group-aria-[current=page]:text-primary";

export function findSectionTheme(
  destinations: NavigationDestination[],
  pathname: string,
): SectionColor | null {
  const current = destinations.find(
    (destination) =>
      destination.hasSectionTheme &&
      isCurrentDestination(destination, pathname),
  );
  return current?.color ?? null;
}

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
