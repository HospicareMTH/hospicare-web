import {
  HistoryIcon,
  LeftToRightListBulletIcon,
  Mail01Icon,
  Settings02Icon,
  UserGroupIcon,
  UserShield01Icon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";

import {
  ADMISSIONS_DESTINATION,
  DOCUMENTATION_DESTINATION,
  EPICRISES_DESTINATION,
  GUESTS_DESTINATION,
  REPORTS_DESTINATION,
  type SectionColor,
} from "@/components/shared/navigation";

import { type Permission, PERMISSION_GROUPS } from "../permissions";

type PermissionGroup = (typeof PERMISSION_GROUPS)[number];
type PermissionGroupKey = PermissionGroup["key"];

export type PermissionEntry = { key: Permission; label: string };

export type PermissionModuleSection = {
  key: string;
  title: string | null;
  keywords: readonly string[];
  permissions: readonly PermissionEntry[];
};

export type PermissionModule = {
  key: string;
  label: string;
  icon: IconSvgElement;
  color: SectionColor | null;
  keywords: readonly string[];
  sections: readonly PermissionModuleSection[];
};

const ATTACHMENT_KEYWORDS = ["archivo", "documento", "anexo", "subir"];

// La acción sale del último tramo de la clave: guests.records.manual_create es crear.
const ACTION_KEYWORDS: readonly {
  suffix: string;
  keywords: readonly string[];
}[] = [
  { suffix: "view", keywords: ["consultar", "leer", "mirar", "acceso"] },
  { suffix: "create", keywords: ["cargar", "agregar", "nuevo", "registrar"] },
  { suffix: "update", keywords: ["editar", "cambiar", "corregir"] },
  { suffix: "annul", keywords: ["cancelar", "invalidar"] },
  { suffix: "delete", keywords: ["borrar", "quitar", "dar de baja"] },
  { suffix: "export", keywords: ["excel", "descargar", "planilla"] },
  { suffix: "print", keywords: ["pdf"] },
];

export function findActionKeywords(permission: Permission): readonly string[] {
  const action = permission.split(".").at(-1) ?? "";
  return (
    ACTION_KEYWORDS.find(({ suffix }) => action.endsWith(suffix))?.keywords ??
    []
  );
}

function findGroup(key: PermissionGroupKey): PermissionGroup {
  const group = PERMISSION_GROUPS.find((candidate) => candidate.key === key);
  if (!group) {
    throw new Error(`No existe el grupo de permisos ${key}.`);
  }
  return group;
}

function listGroupPermissions(
  key: PermissionGroupKey,
  keyPrefix = "",
): PermissionEntry[] {
  const permissions: readonly PermissionEntry[] = findGroup(key).permissions;
  return permissions.filter((permission) =>
    permission.key.startsWith(keyPrefix),
  );
}

function wholeGroupSection(key: PermissionGroupKey): PermissionModuleSection {
  return {
    key,
    title: null,
    keywords: [],
    permissions: listGroupPermissions(key),
  };
}

function singleSectionModule(
  module: Omit<PermissionModule, "sections">,
  groupKey: PermissionGroupKey,
): PermissionModule {
  return { ...module, sections: [wholeGroupSection(groupKey)] };
}

const CATALOG_GROUP_KEYS = [
  "relationship_types",
  "healthcare_professionals",
  "health_insurance_providers",
  "information_awareness_options",
  "religion_options",
  "ecog_score_options",
  "oncological_treatment_options",
  "metastasis_location_options",
  "surgery_options",
  "guest_clinical_catalog_options",
] as const satisfies readonly PermissionGroupKey[];

// RF-ROL-06: los módulos siguen el orden del menú principal y, después, el de Administración.
export const PERMISSION_MODULES: readonly PermissionModule[] = [
  {
    key: "admissions",
    label: ADMISSIONS_DESTINATION.label,
    icon: ADMISSIONS_DESTINATION.icon,
    color: ADMISSIONS_DESTINATION.color,
    keywords: ["entrevista", "ingreso"],
    sections: [
      {
        key: "admissions-interviews",
        title: "Entrevistas",
        keywords: [],
        permissions: listGroupPermissions(
          "admissions",
          "admissions.interviews.",
        ),
      },
      {
        key: "admissions-attachments",
        title: "Adjuntos",
        keywords: ATTACHMENT_KEYWORDS,
        permissions: listGroupPermissions(
          "admissions",
          "admissions.attachments.",
        ),
      },
    ],
  },
  {
    key: "guests",
    label: GUESTS_DESTINATION.label,
    icon: GUESTS_DESTINATION.icon,
    color: GUESTS_DESTINATION.color,
    keywords: ["paciente", "internado", "ficha", "historia clínica"],
    sections: [
      {
        key: "guests-records",
        title: "Registros",
        keywords: [],
        permissions: listGroupPermissions("guests", "guests.records."),
      },
      {
        key: "guests-cam-evaluations",
        title: "Evaluación CAM",
        keywords: ["delirium", "confusión"],
        permissions: listGroupPermissions("guests", "guests.cam_evaluations."),
      },
      {
        key: "guests-physical-evaluations",
        title: "Evaluación física de ingreso",
        keywords: ["esas", "ecog", "enfermería", "signos vitales"],
        permissions: listGroupPermissions(
          "guests",
          "guests.physical_evaluations.",
        ),
      },
      {
        key: "guests-physical-evaluation-attachments",
        title: "Adjuntos de la evaluación física",
        keywords: ATTACHMENT_KEYWORDS,
        permissions: listGroupPermissions(
          "guests",
          "guests.physical_evaluation_attachments.",
        ),
      },
      {
        key: "guests-daily-evolutions",
        title: "Evolución diaria",
        keywords: ["seguimiento", "nota"],
        permissions: listGroupPermissions("guests", "guests.daily_evolutions."),
      },
      {
        key: "guests-medical-orders",
        title: "Indicaciones",
        keywords: ["orden médica", "medicación", "receta"],
        permissions: listGroupPermissions("guests", "guests.medical_orders."),
      },
      {
        key: "guests-team-meetings",
        title: "Reunión de equipo",
        keywords: ["resumen", "interdisciplinaria"],
        permissions: listGroupPermissions("guests", "guests.team_meetings."),
      },
      {
        key: "guests-folders",
        title: "Carpeta",
        keywords: [],
        permissions: listGroupPermissions("guests", "guests.folders."),
      },
    ],
  },
  singleSectionModule(
    {
      key: "epicrises",
      label: EPICRISES_DESTINATION.label,
      icon: EPICRISES_DESTINATION.icon,
      color: EPICRISES_DESTINATION.color,
      keywords: ["alta", "cierre", "egreso", "fallecimiento"],
    },
    "epicrises",
  ),
  singleSectionModule(
    {
      key: "dashboard",
      label: findGroup("dashboard").label,
      icon: REPORTS_DESTINATION.icon,
      color: null,
      keywords: ["tablero", "indicadores", "estadísticas"],
    },
    "dashboard",
  ),
  singleSectionModule(
    {
      key: "documentation",
      label: DOCUMENTATION_DESTINATION.label,
      icon: DOCUMENTATION_DESTINATION.icon,
      color: null,
      keywords: ["manual", "ayuda"],
    },
    "documentation",
  ),
  singleSectionModule(
    {
      key: "roles",
      label: findGroup("roles").label,
      icon: UserShield01Icon,
      color: null,
      keywords: ["perfiles"],
    },
    "roles",
  ),
  singleSectionModule(
    {
      key: "users",
      label: findGroup("users").label,
      icon: UserGroupIcon,
      color: null,
      keywords: ["personas", "cuentas", "accesos"],
    },
    "users",
  ),
  singleSectionModule(
    {
      key: "invitations",
      label: findGroup("invitations").label,
      icon: Mail01Icon,
      color: null,
      keywords: ["invitar"],
    },
    "invitations",
  ),
  {
    key: "catalogs",
    label: "Catálogos clínicos",
    icon: LeftToRightListBulletIcon,
    color: null,
    keywords: [],
    sections: CATALOG_GROUP_KEYS.map((groupKey) => ({
      ...wholeGroupSection(groupKey),
      title: findGroup(groupKey).label,
    })),
  },
  singleSectionModule(
    {
      key: "system-settings",
      label: findGroup("system_settings").label,
      icon: Settings02Icon,
      color: null,
      keywords: [
        "ajustes",
        "número de historia clínica",
        "ventana de edición",
        "plantilla",
      ],
    },
    "system_settings",
  ),
  singleSectionModule(
    {
      key: "activity-log",
      label: findGroup("activity_log").label,
      icon: HistoryIcon,
      color: null,
      keywords: ["auditoría", "historial"],
    },
    "activity_log",
  ),
];

export function listModulePermissions(module: PermissionModule): Permission[] {
  return module.sections.flatMap((section) =>
    section.permissions.map((permission) => permission.key),
  );
}
