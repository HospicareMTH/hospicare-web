import { AlertCircleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { LoadingStatus } from "@/components/shared/loading-status";
import { ADMISSIONS_DESTINATION } from "@/components/shared/navigation";
import { SectionSheet } from "@/components/shared/section-sheet";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/modules/access";
import { getBusinessDate } from "@/platform/dates";

import { buildAdmissionInterviewPath } from "../schemas";
import {
  ADMISSION_INTERVIEW_REJECTION_MESSAGES,
  type AdmissionInterviewView,
  findAdmissionInterview,
  type FindInterviewIdsWithClosedGuest,
  loadInterviewFormOptions,
} from "../service";
import {
  type AdditionalFormTab,
  AdmissionInterviewForm,
} from "./admission-interview-form";

const EDIT_TITLE = "Editar entrevista";

type EditAdmissionInterviewScreenProps = {
  params: Promise<{ id: string }>;
  renderEditNotice: (interviewId: string) => ReactNode;
  findInterviewIdsWithClosedGuest: FindInterviewIdsWithClosedGuest;
  loadAttachmentsTab: (
    interviewId: string,
  ) => Promise<AdditionalFormTab | null>;
};

// RF-ENT-04 y RN-05: por qué la entrevista ya no se puede editar, o null si se puede.
async function findEditLockMessage(
  interview: AdmissionInterviewView,
  findInterviewIdsWithClosedGuest: FindInterviewIdsWithClosedGuest,
): Promise<string | null> {
  if (interview.isAnnulled) {
    return ADMISSION_INTERVIEW_REJECTION_MESSAGES.annulled;
  }
  const closedInterviewIds = await findInterviewIdsWithClosedGuest([
    interview.id,
  ]);
  return closedInterviewIds.length > 0
    ? ADMISSION_INTERVIEW_REJECTION_MESSAGES.closedByEpicrisis
    : null;
}

async function EditAdmissionInterviewContent({
  params,
  renderEditNotice,
  findInterviewIdsWithClosedGuest,
  loadAttachmentsTab,
}: EditAdmissionInterviewScreenProps) {
  const { access } = await requirePermission("admissions.interviews.update");
  const { id } = await params;
  const interview = await findAdmissionInterview(id);
  if (!interview) {
    notFound();
  }
  const lockMessage = await findEditLockMessage(
    interview,
    findInterviewIdsWithClosedGuest,
  );
  if (lockMessage) {
    return (
      <SectionSheet destination={ADMISSIONS_DESTINATION} title={EDIT_TITLE}>
        <Alert>
          <HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
          <AlertDescription className="text-base">
            {lockMessage}
          </AlertDescription>
        </Alert>
        <div>
          <Button
            asChild
            variant="outline"
            className={DIALOG_BUTTON_CLASS_NAME}
          >
            <Link href={buildAdmissionInterviewPath(interview.id)}>
              Ver la entrevista
            </Link>
          </Button>
        </div>
      </SectionSheet>
    );
  }
  const { catalogFields, religionOtherOptionId } =
    await loadInterviewFormOptions(access, interview.details);
  const attachmentsTab = await loadAttachmentsTab(interview.id);

  return (
    <SectionSheet destination={ADMISSIONS_DESTINATION} title={EDIT_TITLE}>
      {renderEditNotice(interview.id)}
      <AdmissionInterviewForm
        mode={{
          kind: "edit",
          interviewId: interview.id,
          version: interview.version,
        }}
        initialInterview={interview.details}
        catalogFields={catalogFields}
        religionOtherOptionId={religionOtherOptionId}
        today={getBusinessDate(new Date())}
        additionalTab={attachmentsTab}
      />
    </SectionSheet>
  );
}

export function EditAdmissionInterviewScreen(
  props: EditAdmissionInterviewScreenProps,
) {
  return (
    <Suspense
      fallback={
        <SectionSheet destination={ADMISSIONS_DESTINATION} title={EDIT_TITLE}>
          <LoadingStatus label="Cargando la entrevista…" />
        </SectionSheet>
      }
    >
      <EditAdmissionInterviewContent {...props} />
    </Suspense>
  );
}
