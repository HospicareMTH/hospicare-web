"use client";

import { useState } from "react";

import { DetailList } from "@/components/shared/detail-list";
import { SectionTabPanel, SectionTabs } from "@/components/shared/section-tabs";

import { buildClosureItems, buildSectionItems } from "../epicrisis-items";
import type { EpicrisisView } from "../service";
import {
  EPICRISIS_SECTION_IDS,
  EPICRISIS_SECTION_LABELS,
  EPICRISIS_SECTIONS_LABEL,
  type EpicrisisSectionId,
} from "./epicrisis-sections";

const DETAIL_ID_PREFIX = "epicrisis-detail";
export function EpicrisisDetail({ epicrisis }: { epicrisis: EpicrisisView }) {
  const [activeSectionId, setActiveSectionId] =
    useState<EpicrisisSectionId>("diagnosis");
  const sectionItems = buildSectionItems(epicrisis);

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="epicrisis-closure-title">
        <h2 id="epicrisis-closure-title" className="sr-only">
          Cierre
        </h2>
        <DetailList items={buildClosureItems(epicrisis)} />
      </section>
      <div className="flex flex-col gap-6">
        <SectionTabs
          idPrefix={DETAIL_ID_PREFIX}
          label={EPICRISIS_SECTIONS_LABEL}
          tabs={EPICRISIS_SECTION_IDS.map((sectionId) => ({
            id: sectionId,
            label: EPICRISIS_SECTION_LABELS[sectionId],
            hasErrors: false,
          }))}
          activeTabId={activeSectionId}
          onActiveTabChange={setActiveSectionId}
        />
        {EPICRISIS_SECTION_IDS.map((sectionId) => (
          <SectionTabPanel
            key={sectionId}
            idPrefix={DETAIL_ID_PREFIX}
            tabId={sectionId}
            activeTabId={activeSectionId}
          >
            <DetailList items={sectionItems[sectionId]} />
          </SectionTabPanel>
        ))}
      </div>
    </div>
  );
}
