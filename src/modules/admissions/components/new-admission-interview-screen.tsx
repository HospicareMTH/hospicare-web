import { Suspense } from "react";

import { LoadingStatus } from "@/components/shared/loading-status";
import { requirePermission } from "@/modules/access";
import { getBusinessDate } from "@/platform/dates";

import { buildEmptyInterview } from "../schemas";
import { loadInterviewFormOptions } from "../service";
import {
  type AdditionalFormTab,
  AdmissionInterviewForm,
} from "./admission-interview-form";

type NewAdmissionInterviewScreenProps = {
  loadAttachmentsTab: () => Promise<AdditionalFormTab | null>;
};

async function NewAdmissionInterviewContent({
  loadAttachmentsTab,
}: NewAdmissionInterviewScreenProps) {
  const { access } = await requirePermission("admissions.interviews.create");
  const { catalogFields, religionOtherOptionId } =
    await loadInterviewFormOptions(access, null);
  const today = getBusinessDate(new Date());
  const attachmentsTab = await loadAttachmentsTab();

  return (
    <AdmissionInterviewForm
      mode={{ kind: "create" }}
      initialInterview={buildEmptyInterview(today)}
      catalogFields={catalogFields}
      religionOtherOptionId={religionOtherOptionId}
      today={today}
      additionalTab={attachmentsTab}
    />
  );
}

export function NewAdmissionInterviewScreen(
  props: NewAdmissionInterviewScreenProps,
) {
  return (
    <Suspense fallback={<LoadingStatus label="Cargando el formulario…" />}>
      <NewAdmissionInterviewContent {...props} />
    </Suspense>
  );
}
