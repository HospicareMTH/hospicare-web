"use client";

import { type ReactNode, useId, useState } from "react";

import { SectionTabPanel, SectionTabs } from "@/components/shared/section-tabs";

import {
  DEFAULT_GUEST_TAB,
  GUEST_TAB_PARAMETER,
  type GuestTab,
} from "../schemas";

export type GuestTabPanel = {
  value: GuestTab;
  label: string;
  content: ReactNode;
};

const GUEST_TABS_LABEL = "Secciones del huésped";

// RF-HUE-04: la pestaña activa queda en la dirección sin volver a cargar la ficha.
function keepTabInAddress(tab: GuestTab) {
  const url = new URL(window.location.href);
  if (tab === DEFAULT_GUEST_TAB) {
    url.searchParams.delete(GUEST_TAB_PARAMETER);
  } else {
    url.searchParams.set(GUEST_TAB_PARAMETER, tab);
  }
  window.history.replaceState(null, "", url);
}

export function GuestTabs({
  initialTab,
  panels,
}: {
  initialTab: GuestTab;
  panels: GuestTabPanel[];
}) {
  const idPrefix = useId();
  const [activeTab, setActiveTab] = useState<GuestTab>(initialTab);

  function changeTab(nextTab: GuestTab) {
    setActiveTab(nextTab);
    keepTabInAddress(nextTab);
  }

  return (
    <div className="flex flex-col gap-6">
      <SectionTabs
        idPrefix={idPrefix}
        label={GUEST_TABS_LABEL}
        tabs={panels.map(({ value, label }) => ({
          id: value,
          label,
          hasErrors: false,
        }))}
        activeTabId={activeTab}
        onActiveTabChange={changeTab}
      />
      {panels.map(({ value, content }) => (
        <SectionTabPanel
          key={value}
          idPrefix={idPrefix}
          tabId={value}
          activeTabId={activeTab}
        >
          <div className="text-base">{value === activeTab && content}</div>
        </SectionTabPanel>
      ))}
    </div>
  );
}
