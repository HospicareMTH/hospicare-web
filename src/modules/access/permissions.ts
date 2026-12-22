type PermissionGroupDefinition = {
  key: string;
  label: string;
  permissions: readonly { key: string; label: string }[];
};

function catalogPermissionGroup<Key extends string>(key: Key, label: string) {
  return {
    key,
    label,
    permissions: [
      { key: `admin.${key}.view`, label: "Ver" },
      { key: `admin.${key}.create`, label: "Crear" },
      { key: `admin.${key}.update`, label: "Modificar" },
      { key: `admin.${key}.delete`, label: "Desactivar" },
    ],
  } as const;
}

const CATALOG_PERMISSION_GROUPS = [
  catalogPermissionGroup("relationship_types", "Vínculos"),
  catalogPermissionGroup("healthcare_professionals", "Profesionales"),
  catalogPermissionGroup("health_insurance_providers", "Obras sociales"),
  catalogPermissionGroup(
    "information_awareness_options",
    "Información general",
  ),
  catalogPermissionGroup("religion_options", "Religión"),
  catalogPermissionGroup("ecog_score_options", "ECOG"),
  catalogPermissionGroup(
    "oncological_treatment_options",
    "Tratamiento oncológico",
  ),
  catalogPermissionGroup("metastasis_location_options", "Lugar de metástasis"),
  catalogPermissionGroup("surgery_options", "Cirugía"),
  catalogPermissionGroup(
    "guest_clinical_catalog_options",
    "Opciones clínicas de huéspedes",
  ),
] as const;

export type CatalogPermissionGroup =
  (typeof CATALOG_PERMISSION_GROUPS)[number]["key"];

export const CATALOG_VIEW_PERMISSIONS = CATALOG_PERMISSION_GROUPS.map(
  (group) => group.permissions[0].key,
);

export const PERMISSION_GROUPS = [
  {
    key: "roles",
    label: "Roles",
    permissions: [
      { key: "admin.roles.view", label: "Ver" },
      { key: "admin.roles.create", label: "Crear" },
      { key: "admin.roles.update", label: "Modificar" },
      { key: "admin.roles.delete", label: "Eliminar" },
      { key: "admin.roles.assign_permissions", label: "Asignar permisos" },
    ],
  },
  {
    key: "users",
    label: "Usuarios",
    permissions: [
      { key: "admin.users.view", label: "Ver" },
      { key: "admin.users.create", label: "Crear" },
      { key: "admin.users.update", label: "Cambiar el rol" },
      { key: "admin.users.revoke", label: "Revocar y restaurar accesos" },
    ],
  },
  {
    key: "invitations",
    label: "Invitaciones",
    permissions: [
      { key: "admin.invitations.view", label: "Ver" },
      { key: "admin.invitations.create", label: "Invitar" },
      { key: "admin.invitations.delete", label: "Revocar" },
    ],
  },
  ...CATALOG_PERMISSION_GROUPS,
  {
    key: "dashboard",
    label: "Reportes del inicio",
    permissions: [
      {
        key: "dashboard.general_operation.view",
        label: "Operación general",
      },
      { key: "dashboard.admissions.view", label: "Admisiones" },
      { key: "dashboard.guests.view", label: "Huéspedes" },
      { key: "dashboard.epicrises.view", label: "Epicrisis" },
      {
        key: "dashboard.clinical_follow_up.view",
        label: "Seguimiento clínico",
      },
      { key: "dashboard.data_quality.view", label: "Calidad de datos" },
      { key: "dashboard.accesses.view", label: "Accesos" },
    ],
  },
  {
    key: "documentation",
    label: "Manual de uso",
    permissions: [{ key: "documentation.app.view", label: "Ver" }],
  },
  {
    key: "admissions",
    label: "Admisiones",
    permissions: [
      { key: "admissions.interviews.view", label: "Ver entrevistas" },
      { key: "admissions.interviews.create", label: "Crear entrevistas" },
      { key: "admissions.interviews.update", label: "Modificar entrevistas" },
      { key: "admissions.interviews.annul", label: "Anular entrevistas" },
      { key: "admissions.interviews.export", label: "Exportar entrevistas" },
      {
        key: "admissions.attachments.view",
        label: "Ver adjuntos de entrevistas",
      },
      {
        key: "admissions.attachments.create",
        label: "Subir adjuntos a entrevistas",
      },
      {
        key: "admissions.attachments.delete",
        label: "Eliminar adjuntos de entrevistas",
      },
    ],
  },
  {
    key: "guests",
    label: "Internaciones",
    permissions: [
      { key: "guests.records.view", label: "Ver huéspedes" },
      {
        key: "guests.records.create",
        label: "Crear huéspedes desde entrevistas",
      },
      {
        key: "guests.records.manual_create",
        label: "Crear huéspedes sin entrevista",
      },
      { key: "guests.records.update", label: "Modificar huéspedes" },
      { key: "guests.records.annul", label: "Anular huéspedes" },
      { key: "guests.records.export", label: "Exportar huéspedes" },
      { key: "guests.cam_evaluations.view", label: "Ver evaluaciones CAM" },
      {
        key: "guests.cam_evaluations.create",
        label: "Crear evaluaciones CAM",
      },
      {
        key: "guests.cam_evaluations.update",
        label: "Modificar evaluaciones CAM",
      },
      {
        key: "guests.physical_evaluations.view",
        label: "Ver evaluaciones físicas de ingreso",
      },
      {
        key: "guests.physical_evaluations.create",
        label: "Crear evaluaciones físicas de ingreso",
      },
      {
        key: "guests.physical_evaluations.update",
        label: "Modificar evaluaciones físicas de ingreso",
      },
      {
        key: "guests.physical_evaluation_attachments.view",
        label: "Ver adjuntos de evaluaciones físicas de ingreso",
      },
      {
        key: "guests.physical_evaluation_attachments.create",
        label: "Subir adjuntos a evaluaciones físicas de ingreso",
      },
      {
        key: "guests.physical_evaluation_attachments.delete",
        label: "Eliminar adjuntos de evaluaciones físicas de ingreso",
      },
      { key: "guests.daily_evolutions.view", label: "Ver evoluciones" },
      { key: "guests.daily_evolutions.create", label: "Crear evoluciones" },
      { key: "guests.daily_evolutions.update", label: "Modificar evoluciones" },
      { key: "guests.daily_evolutions.annul", label: "Anular evoluciones" },
      { key: "guests.medical_orders.view", label: "Ver indicaciones" },
      { key: "guests.medical_orders.create", label: "Crear indicaciones" },
      { key: "guests.medical_orders.update", label: "Modificar indicaciones" },
      { key: "guests.medical_orders.annul", label: "Anular indicaciones" },
      { key: "guests.team_meetings.view", label: "Ver reuniones de equipo" },
      {
        key: "guests.team_meetings.create",
        label: "Crear reuniones de equipo",
      },
      {
        key: "guests.team_meetings.update",
        label: "Modificar reuniones de equipo",
      },
      {
        key: "guests.team_meetings.annul",
        label: "Anular reuniones de equipo",
      },
      { key: "guests.folders.print", label: "Imprimir carpetas completas" },
    ],
  },
  {
    key: "epicrises",
    label: "Epicrisis",
    permissions: [
      { key: "epicrises.records.view", label: "Ver epicrisis" },
      { key: "epicrises.records.create", label: "Emitir epicrisis" },
      { key: "epicrises.records.update", label: "Modificar epicrisis" },
      { key: "epicrises.records.annul", label: "Anular epicrisis" },
      { key: "epicrises.records.export", label: "Exportar epicrisis" },
    ],
  },
  {
    key: "system_settings",
    label: "Configuración",
    permissions: [
      { key: "admin.system_settings.view", label: "Ver" },
      { key: "admin.system_settings.update", label: "Modificar" },
    ],
  },
  {
    key: "activity_log",
    label: "Registro de actividad",
    permissions: [
      { key: "admin.logs.view", label: "Ver" },
      { key: "admin.logs.export", label: "Exportar" },
    ],
  },
] as const satisfies readonly PermissionGroupDefinition[];

export type Permission =
  (typeof PERMISSION_GROUPS)[number]["permissions"][number]["key"];

export const ALL_PERMISSIONS: readonly Permission[] = PERMISSION_GROUPS.flatMap(
  (group) => group.permissions.map((permission) => permission.key),
);

const PERMISSION_KEYS: ReadonlySet<string> = new Set(ALL_PERMISSIONS);

export function isPermission(candidate: string): candidate is Permission {
  return PERMISSION_KEYS.has(candidate);
}
