"use client";

import { ArrowDown01Icon, ArrowUp01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useLayoutEffect, useRef, useState } from "react";

import {
  Byline,
  type ClarificationEntry,
  ClarificationList,
  type ClinicalRecordByline,
  LockedRecordBadge,
} from "@/components/shared/clinical-record-byline";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

import { MEDICAL_ORDER_CLARIFICATION_LABEL } from "../schemas";

export type MedicalOrderEntryData = ClinicalRecordByline & {
  id: string;
  text: string;
  isLocked: boolean;
  clarifications: ClarificationEntry[];
};

function hasHiddenOverflow(element: HTMLElement): boolean {
  return element.scrollHeight > element.clientHeight;
}

// RF-IND-01: las indicaciones son largas; cerradas muestran sus primeros renglones.
export function MedicalOrderEntry({
  medicalOrder,
}: {
  medicalOrder: MedicalOrderEntryData;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);
  const textRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const textElement = textRef.current;
    if (isExpanded || !textElement) {
      return;
    }
    const measure = () => setIsTruncated(hasHiddenOverflow(textElement));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [isExpanded]);

  return (
    <li className="flex flex-col gap-3 border-t py-5 first:border-t-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-sm text-muted-foreground">
          <Byline byline={medicalOrder} />
        </p>
        {medicalOrder.isLocked && <LockedRecordBadge />}
      </div>

      <Collapsible
        open={isExpanded}
        onOpenChange={setIsExpanded}
        className="flex flex-col items-start gap-2"
      >
        <CollapsibleContent
          forceMount
          ref={textRef}
          className="max-w-prose text-base whitespace-pre-line data-[state=closed]:line-clamp-8"
        >
          {medicalOrder.text}
        </CollapsibleContent>
        {isTruncated && (
          <CollapsibleTrigger asChild>
            <Button variant="ghost" className="h-9 px-2 text-sm">
              <HugeiconsIcon
                icon={isExpanded ? ArrowUp01Icon : ArrowDown01Icon}
                data-icon="inline-start"
                aria-hidden="true"
              />
              {isExpanded ? "Mostrar menos" : "Mostrar completa"}
            </Button>
          </CollapsibleTrigger>
        )}
      </Collapsible>

      <ClarificationList
        clarifications={medicalOrder.clarifications}
        label={MEDICAL_ORDER_CLARIFICATION_LABEL}
      />
    </li>
  );
}
