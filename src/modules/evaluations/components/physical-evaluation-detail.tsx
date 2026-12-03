import type { ReactNode } from "react";

import { DetailList } from "@/components/shared/detail-list";

import {
  buildPhysicalEvaluationLeadItems,
  buildPhysicalEvaluationParts,
  type PhysicalEvaluationBlock,
  type PhysicalEvaluationPart,
} from "../evaluation-items";
import type { PhysicalEvaluationView } from "../service";

const TITLE_ID_PREFIX = "physical-evaluation-detail";

function titleIdOf(id: string): string {
  return `${TITLE_ID_PREFIX}-${id}-title`;
}

function DetailBlock({ block }: { block: PhysicalEvaluationBlock }) {
  const titleId = titleIdOf(block.id);
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 border-t pt-6 first:border-t-0 first:pt-0"
    >
      <h4 id={titleId} className="text-base font-semibold">
        {block.title}
      </h4>
      {block.notice ? (
        <p className="text-base text-muted-foreground">{block.notice}</p>
      ) : (
        <DetailList items={block.items} />
      )}
    </section>
  );
}

function DetailPart({
  part,
  children,
}: {
  part: PhysicalEvaluationPart;
  children: ReactNode;
}) {
  const titleId = titleIdOf(part.id);
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-6">
      <h3
        id={titleId}
        className="rounded-lg bg-muted px-4 py-2 text-base font-semibold"
      >
        {part.title}
      </h3>
      {children}
    </section>
  );
}

// RF-FIS-02: la pestaña repite la jerarquía del formulario: dos partes y los bloques de enfermería.
export function PhysicalEvaluationDetail({
  evaluation,
}: {
  evaluation: PhysicalEvaluationView;
}) {
  return (
    <div className="flex flex-col gap-10">
      <DetailList items={buildPhysicalEvaluationLeadItems(evaluation)} />
      {buildPhysicalEvaluationParts(evaluation).map((part) => (
        <DetailPart key={part.id} part={part}>
          {part.items.length > 0 && <DetailList items={part.items} />}
          {part.blocks.length > 0 && (
            <div className="flex flex-col gap-6">
              {part.blocks.map((block) => (
                <DetailBlock key={block.id} block={block} />
              ))}
            </div>
          )}
        </DetailPart>
      ))}
    </div>
  );
}
