import { describe, expect, it } from "vitest";

import type { AttachmentTargetKind } from "@/modules/attachments";

import { findEntrySectionColor } from "./section-colors";

const INTERVIEW_ATTACHMENT_ID = "00000000-0000-4000-8000-000000000051";
const EVALUATION_ATTACHMENT_ID = "00000000-0000-4000-8000-000000000052";

const ATTACHMENT_TARGET_KINDS: ReadonlyMap<string, AttachmentTargetKind> =
  new Map([
    [INTERVIEW_ATTACHMENT_ID, "admissionInterview"],
    [EVALUATION_ATTACHMENT_ID, "physicalEvaluation"],
  ]);

function findColor(resource: string, resourceId: string | null = null) {
  return findEntrySectionColor(
    { resource, resourceId },
    ATTACHMENT_TARGET_KINDS,
  );
}

describe("RNF-27: color de las entradas del registro de actividad", () => {
  it("RNF-27: Admisiones en verde, Internaciones en ocre y Epicrisis en ciruela", () => {
    expect(findColor("admission_interview")).toBe("green");
    expect(findColor("admission_interview_surgery")).toBe("green");
    expect(findColor("guest")).toBe("ochre");
    expect(findColor("physical_evaluation_mouth")).toBe("ochre");
    expect(findColor("daily_evolution_clarification")).toBe("ochre");
    expect(findColor("medical_order")).toBe("ochre");
    expect(findColor("team_meeting_clarification")).toBe("ochre");
    expect(findColor("epicrisis")).toBe("plum");
    expect(findColor("epicrisis_sedation_reason")).toBe("plum");
  });

  it("RNF-27: la actividad del resto del sistema no lleva color", () => {
    expect(findColor("session")).toBeNull();
    expect(findColor("role_permission")).toBeNull();
    expect(findColor("catalog_option")).toBeNull();
    expect(findColor("healthcare_professional")).toBeNull();
    expect(findColor("system_setting")).toBeNull();
    expect(findColor("unlisted_resource")).toBeNull();
  });

  it("RNF-27: un adjunto toma el color del registro al que pertenece", () => {
    expect(findColor("attachment", INTERVIEW_ATTACHMENT_ID)).toBe("green");
    expect(findColor("attachment", EVALUATION_ATTACHMENT_ID)).toBe("ochre");
  });

  it("RNF-27: un adjunto sin destino conocido no lleva color", () => {
    expect(findColor("attachment")).toBeNull();
    expect(
      findColor("attachment", "00000000-0000-4000-8000-000000000053"),
    ).toBeNull();
  });
});
