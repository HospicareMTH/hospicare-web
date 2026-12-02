"use client";

import { type ReactNode, useState } from "react";

import { DetailList } from "@/components/shared/detail-list";
import {
  type SectionTab,
  SectionTabPanel,
  SectionTabs,
} from "@/components/shared/section-tabs";

import { buildInterviewSectionItems } from "../interview-items";
import type { AdmissionInterviewDetailsInput } from "../schemas";
import type { InterviewCatalogFields } from "../service";
import {
  INTERVIEW_SECTION_IDS,
  INTERVIEW_SECTION_LABELS,
  INTERVIEW_SECTIONS_LABEL,
  type InterviewSectionId,
} from "./interview-sections";

const DETAIL_ID_PREFIX = "admission-interview-detail";
const ADDITIONAL_TAB_ID = "additional";

export type AdditionalDetailTab = { label: string; content: ReactNode };

type DetailTabId = InterviewSectionId | typeof ADDITIONAL_TAB_ID;

export function AdmissionInterviewDetail({
  interview,
  catalogFields,
  religionOtherOptionId,
  additionalTab,
}: {
  interview: AdmissionInterviewDetailsInput;
  catalogFields: InterviewCatalogFields;
  religionOtherOptionId: string | null;
  additionalTab: AdditionalDetailTab | null;
}) {
  const [activeSectionId, setActiveSectionId] = useState<DetailTabId>("guest");
  const sectionItems = buildInterviewSectionItems(interview, {
    catalogFields,
    religionOtherOptionId,
  });

  const sectionTabs: SectionTab<DetailTabId>[] = INTERVIEW_SECTION_IDS.map(
    (sectionId) => ({
      id: sectionId,
      label: INTERVIEW_SECTION_LABELS[sectionId],
      hasErrors: false,
    }),
  );
  const additionalTabs: SectionTab<DetailTabId>[] = additionalTab
    ? [{ id: ADDITIONAL_TAB_ID, label: additionalTab.label, hasErrors: false }]
    : [];
  const tabs = [...sectionTabs, ...additionalTabs];

  return (
    <div className="flex flex-col gap-6">
      <SectionTabs
        idPrefix={DETAIL_ID_PREFIX}
        label={INTERVIEW_SECTIONS_LABEL}
        tabs={tabs}
        activeTabId={activeSectionId}
        onActiveTabChange={setActiveSectionId}
      />
      {INTERVIEW_SECTION_IDS.map((sectionId) => (
        <SectionTabPanel
          key={sectionId}
          idPrefix={DETAIL_ID_PREFIX}
          tabId={sectionId}
          activeTabId={activeSectionId}
        >
          <DetailList items={sectionItems[sectionId]} />
        </SectionTabPanel>
      ))}
      {additionalTab && (
        <SectionTabPanel
          idPrefix={DETAIL_ID_PREFIX}
          tabId={ADDITIONAL_TAB_ID}
          activeTabId={activeSectionId}
        >
          {additionalTab.content}
        </SectionTabPanel>
      )}
    </div>
  );
}
