import type { ReactNode } from "react";

import { DetailList } from "@/components/shared/detail-list";

import {
  buildPhysicalEvaluationBlocks,
  buildPhysicalEvaluationLeadItems,
} from "../evaluation-items";
import type { PhysicalEvaluationView } from "../service";

const BLOCK_TITLE_ID_PREFIX = "physical-evaluation-detail";

function DetailBlock({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  const titleId = `${BLOCK_TITLE_ID_PREFIX}-${id}-title`;
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 border-t pt-6"
    >
      <h3 id={titleId} className="text-base font-semibold">
        {title}
      </h3>
      {children}
    </section>
  );
}

export function PhysicalEvaluationDetail({
  evaluation,
}: {
  evaluation: PhysicalEvaluationView;
}) {
  return (
    <div className="flex flex-col gap-6">
      <DetailList items={buildPhysicalEvaluationLeadItems(evaluation)} />
      {buildPhysicalEvaluationBlocks(evaluation).map((block) => (
        <DetailBlock key={block.id} id={block.id} title={block.title}>
          {block.notice ? (
            <p className="text-base text-muted-foreground">{block.notice}</p>
          ) : (
            <DetailList items={block.items} />
          )}
        </DetailBlock>
      ))}
    </div>
  );
}
