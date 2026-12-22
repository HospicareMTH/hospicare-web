import type { AuditOperation } from "@/modules/audit";
import {
  type ListQuery,
  type ListSort,
  parseListQuery,
  readSearchParam,
  type SearchParams,
} from "@/platform/list-query";

import { AUDIT_RESOURCES, type AuditResource } from "./labels";

export const ACTIVITY_LOG_PATH = "/admin/actividad";

export const ACTIVITY_LOG_TABLE_KEY = "activity-log";

export const ACTIVITY_LOG_EXPORT_PATH = "/admin/actividad/exportar";
export const ACTIVITY_LOG_EXPORT_FILE_NAME = "registro-de-actividad";

export const DEFAULT_HIDDEN_ACTIVITY_LOG_COLUMNS = [
  "targetUserName",
  "ipAddress",
  "userAgent",
] as const;

export const OPERATION_FILTER_PARAMETER = "operacion";
export const RESOURCE_FILTER_PARAMETER = "recurso";

export const OPERATION_PARAMETERS: Record<AuditOperation, string> = {
  create: "alta",
  update: "actualizacion",
  delete: "baja",
  access: "acceso",
  session: "sesion",
  security: "seguridad",
};

function isAuditOperation(candidate: string): candidate is AuditOperation {
  return Object.hasOwn(OPERATION_PARAMETERS, candidate);
}

export const AUDIT_OPERATIONS: readonly AuditOperation[] =
  Object.keys(OPERATION_PARAMETERS).filter(isAuditOperation);

export const RESOURCE_PARAMETERS: Record<AuditResource, string> = {
  session: "sesion",
  user: "usuario",
  account: "datos-de-ingreso",
  two_factor: "segundo-factor",
  passkey: "dispositivo-con-huella-o-rostro",
  role: "rol",
  user_role: "rol-de-usuario",
  role_permission: "permisos-de-rol",
  invitation: "invitacion",
  table_column_preference: "columnas-de-listados",
  home_view_preference: "vista-del-inicio",
  catalog_option: "opcion-de-catalogo",
  healthcare_professional: "profesional-de-salud",
  admission_interview: "entrevista-de-admision",
  admission_interview_surgery: "cirugia-de-entrevista",
  guest: "huesped",
  guest_hospitalization_reason: "motivo-de-internacion",
  guest_uncontrolled_symptom: "sintoma-no-controlado",
  cam_evaluation: "evaluacion-cam",
  physical_evaluation: "evaluacion-fisica",
  physical_evaluation_hygiene: "higiene-de-evaluacion-fisica",
  physical_evaluation_mouth: "boca-de-evaluacion-fisica",
  physical_evaluation_catarsis: "catarsis-de-evaluacion-fisica",
  physical_evaluation_catarsis_consistency:
    "consistencia-de-catarsis-de-evaluacion-fisica",
  daily_evolution: "evolucion-diaria",
  daily_evolution_clarification: "nota-aclaratoria",
  medical_order: "indicacion",
  medical_order_clarification: "nota-aclaratoria-de-indicacion",
  team_meeting: "reunion-de-equipo",
  team_meeting_clarification: "nota-aclaratoria-de-reunion-de-equipo",
  epicrisis: "epicrisis",
  epicrisis_sedation_medication: "medicacion-de-sedacion",
  epicrisis_sedation_reason: "motivo-de-sedacion",
  attachment: "adjunto",
  system_setting: "configuracion",
  audit_log: "registro-de-actividad",
};

export const ACTIVITY_LOG_SORT_KEYS = ["occurredAt"] as const;

export type ActivityLogSortKey = (typeof ACTIVITY_LOG_SORT_KEYS)[number];

export const DEFAULT_ACTIVITY_LOG_SORT: ListSort<ActivityLogSortKey> = {
  key: "occurredAt",
  isDescending: true,
};

export type ActivityLogListQuery = ListQuery<ActivityLogSortKey> & {
  operation: AuditOperation | null;
  resource: AuditResource | null;
};

function findByParameter<Value extends string>(
  values: readonly Value[],
  parameters: Record<Value, string>,
  candidate: string | undefined,
): Value | null {
  return values.find((value) => parameters[value] === candidate) ?? null;
}

export function parseActivityLogListQuery(
  searchParams: SearchParams,
): ActivityLogListQuery {
  return {
    ...parseListQuery(
      searchParams,
      ACTIVITY_LOG_SORT_KEYS,
      DEFAULT_ACTIVITY_LOG_SORT,
    ),
    operation: findByParameter(
      AUDIT_OPERATIONS,
      OPERATION_PARAMETERS,
      readSearchParam(searchParams, OPERATION_FILTER_PARAMETER),
    ),
    resource: findByParameter(
      AUDIT_RESOURCES,
      RESOURCE_PARAMETERS,
      readSearchParam(searchParams, RESOURCE_FILTER_PARAMETER),
    ),
  };
}
