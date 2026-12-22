import {
  ADMISSIONS_DESTINATION,
  EPICRISES_DESTINATION,
  GUESTS_DESTINATION,
  type SectionColor,
} from "@/components/shared/navigation";
import type { AttachmentTargetKind } from "@/modules/attachments";

import { type AuditResource, isAuditResource } from "./labels";

const ADMISSIONS_COLOR = ADMISSIONS_DESTINATION.color;
const GUESTS_COLOR = GUESTS_DESTINATION.color;
const EPICRISES_COLOR = EPICRISES_DESTINATION.color;

export const ATTACHMENT_RESOURCE: AuditResource = "attachment";

// RNF-27: la actividad de Admisiones, Internaciones y Epicrisis lleva su color; la del resto del sistema, ninguno.
const RESOURCE_SECTION_COLORS: Record<AuditResource, SectionColor | null> = {
  session: null,
  user: null,
  account: null,
  two_factor: null,
  passkey: null,
  role: null,
  user_role: null,
  role_permission: null,
  invitation: null,
  table_column_preference: null,
  home_view_preference: null,
  catalog_option: null,
  healthcare_professional: null,
  admission_interview: ADMISSIONS_COLOR,
  admission_interview_surgery: ADMISSIONS_COLOR,
  guest: GUESTS_COLOR,
  guest_hospitalization_reason: GUESTS_COLOR,
  guest_uncontrolled_symptom: GUESTS_COLOR,
  cam_evaluation: GUESTS_COLOR,
  physical_evaluation: GUESTS_COLOR,
  physical_evaluation_hygiene: GUESTS_COLOR,
  physical_evaluation_mouth: GUESTS_COLOR,
  physical_evaluation_catarsis: GUESTS_COLOR,
  physical_evaluation_catarsis_consistency: GUESTS_COLOR,
  daily_evolution: GUESTS_COLOR,
  daily_evolution_clarification: GUESTS_COLOR,
  medical_order: GUESTS_COLOR,
  medical_order_clarification: GUESTS_COLOR,
  team_meeting: GUESTS_COLOR,
  team_meeting_clarification: GUESTS_COLOR,
  epicrisis: EPICRISES_COLOR,
  epicrisis_sedation_medication: EPICRISES_COLOR,
  epicrisis_sedation_reason: EPICRISES_COLOR,
  attachment: null,
  system_setting: null,
  audit_log: null,
};

const ATTACHMENT_TARGET_SECTION_COLORS: Record<
  AttachmentTargetKind,
  SectionColor | null
> = {
  admissionInterview: ADMISSIONS_COLOR,
  physicalEvaluation: GUESTS_COLOR,
};

export function findEntrySectionColor(
  { resource, resourceId }: { resource: string; resourceId: string | null },
  attachmentTargetKinds: ReadonlyMap<string, AttachmentTargetKind>,
): SectionColor | null {
  if (resource === ATTACHMENT_RESOURCE) {
    const targetKind = resourceId && attachmentTargetKinds.get(resourceId);
    return targetKind ? ATTACHMENT_TARGET_SECTION_COLORS[targetKind] : null;
  }
  return isAuditResource(resource) ? RESOURCE_SECTION_COLORS[resource] : null;
}
