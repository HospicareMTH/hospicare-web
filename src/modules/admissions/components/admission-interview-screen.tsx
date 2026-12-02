import { AlertCircleIcon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { LoadingStatus } from "@/components/shared/loading-status";
import { ADMISSIONS_DESTINATION } from "@/components/shared/navigation";
import { SectionSheet } from "@/components/shared/section-sheet";
import { describeRecordAuthor } from "@/components/shared/record-author";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { hasPermission, requirePermission } from "@/modules/access";
import { formatDateTime } from "@/platform/dates";

import { ADMISSIONS_PATH, buildEditAdmissionInterviewPath } from "../schemas";
import {
  ADMISSION_INTERVIEW_REJECTION_MESSAGES,
  type AdmissionInterviewView,
  findAdmissionInterview,
  type FindInterviewIdsWithClosedGuest,
  loadInterviewFormOptions,
} from "../service";
import {
  type AdditionalDetailTab,
  AdmissionInterviewDetail,
} from "./admission-interview-detail";
import { AnnulInterviewButton } from "./annul-interview-button";

const INTERVIEW_TITLE = "Entrevista de admisión";
function RecordHistory({ interview }: { interview: AdmissionInterviewView }) {
  const wasUpdated =
    interview.updatedAt.getTime() !== interview.createdAt.getTime();
  return (
    <p className="text-base text-muted-foreground">
      Cargada el {formatDateTime(interview.createdAt)} por{" "}
      {describeRecordAuthor(interview.createdByName)}.
      {wasUpdated &&
        ` Última modificación el ${formatDateTime(interview.updatedAt)} por ${describeRecordAuthor(interview.updatedByName)}.`}
    </p>
  );
}

export type InterviewAcceptanceSlot = {
  interviewId: string;
  isAnnulled: boolean;
  guestFullName: string;
  guestDni: string;
};

export type InterviewAttachmentsSlot = {
  interviewId: string;
  canChangeAttachments: boolean;
};

type AdmissionInterviewScreenProps = {
  params: Promise<{ id: string }>;
  renderAcceptance: (interview: InterviewAcceptanceSlot) => ReactNode;
  findInterviewIdsWithClosedGuest: FindInterviewIdsWithClosedGuest;
  loadAttachmentsTab: (
    interview: InterviewAttachmentsSlot,
  ) => Promise<AdditionalDetailTab | null>;
};

async function AdmissionInterviewContent({
  params,
  renderAcceptance,
  findInterviewIdsWithClosedGuest,
  loadAttachmentsTab,
}: AdmissionInterviewScreenProps) {
  const { access } = await requirePermission("admissions.interviews.view");
  const { id } = await params;
  const interview = await findAdmissionInterview(id);
  if (!interview) {
    notFound();
  }
  const { catalogFields, religionOtherOptionId } =
    await loadInterviewFormOptions(access, interview.details);
  const [closedInterviewId] = await findInterviewIdsWithClosedGuest([
    interview.id,
  ]);
  const isClosed = closedInterviewId !== undefined;
  const canChange = !interview.isAnnulled && !isClosed;
  const canEdit =
    canChange && hasPermission(access, "admissions.interviews.update");
  const canAnnul =
    canChange && hasPermission(access, "admissions.interviews.annul");
  const attachmentsTab = await loadAttachmentsTab({
    interviewId: interview.id,
    canChangeAttachments: canChange,
  });
  const { guestFirstName, guestLastName } = interview.details;
  const guestFullName = `${guestFirstName} ${guestLastName}`;

  return (
    <SectionSheet destination={ADMISSIONS_DESTINATION} title={guestFullName}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <RecordHistory interview={interview} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button
            asChild
            variant="outline"
            className={DIALOG_BUTTON_CLASS_NAME}
          >
            <Link href={ADMISSIONS_PATH}>Volver a Admisiones</Link>
          </Button>
          {canAnnul && (
            <AnnulInterviewButton
              interviewId={interview.id}
              guestFullName={guestFullName}
            />
          )}
          {canEdit && (
            <Button asChild className={DIALOG_BUTTON_CLASS_NAME}>
              <Link href={buildEditAdmissionInterviewPath(interview.id)}>
                <HugeiconsIcon
                  icon={PencilEdit02Icon}
                  data-icon="inline-start"
                  aria-hidden="true"
                />
                Editar
              </Link>
            </Button>
          )}
        </div>
      </div>
      {renderAcceptance({
        interviewId: interview.id,
        isAnnulled: interview.isAnnulled,
        guestFullName,
        guestDni: interview.details.guestDni,
      })}
      {isClosed && (
        <Alert>
          <HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
          <AlertDescription className="text-base">
            {ADMISSION_INTERVIEW_REJECTION_MESSAGES.closedByEpicrisis}
          </AlertDescription>
        </Alert>
      )}
      {interview.annulment && (
        <Alert>
          <HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
          <AlertDescription className="flex flex-col gap-1 text-base">
            <span>
              Anulada el {formatDateTime(interview.annulment.annulledAt)} por{" "}
              {describeRecordAuthor(interview.annulment.annulledByName)}. Se
              puede consultar, pero ya no se puede modificar.
            </span>
            <span className="whitespace-pre-line">
              Motivo: {interview.annulment.reason}
            </span>
          </AlertDescription>
        </Alert>
      )}
      <AdmissionInterviewDetail
        interview={interview.details}
        catalogFields={catalogFields}
        religionOtherOptionId={religionOtherOptionId}
        additionalTab={attachmentsTab}
      />
    </SectionSheet>
  );
}

export function AdmissionInterviewScreen(props: AdmissionInterviewScreenProps) {
  return (
    <Suspense
      fallback={
        <SectionSheet
          destination={ADMISSIONS_DESTINATION}
          title={INTERVIEW_TITLE}
        >
          <LoadingStatus label="Cargando la entrevista…" />
        </SectionSheet>
      }
    >
      <AdmissionInterviewContent {...props} />
    </Suspense>
  );
}
