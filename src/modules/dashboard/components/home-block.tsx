import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import type { ReactNode } from "react";

import { LoadingStatus } from "@/components/shared/loading-status";
import { Button } from "@/components/ui/button";

export function HomeBlock({
  id,
  title,
  description,
  seeAllHref,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  seeAllHref?: string;
  children: ReactNode;
}) {
  const titleId = `${id}-title`;
  return (
    <section
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-4 rounded-xl border p-4 md:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="flex flex-col gap-0.5">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          {description && (
            <p className="text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        {seeAllHref && (
          <Button asChild variant="ghost" className="-mr-2 h-9 px-2 text-sm">
            <Link href={seeAllHref}>
              Ver todos
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                data-icon="inline-end"
                aria-hidden="true"
              />
            </Link>
          </Button>
        )}
      </div>
      {children}
    </section>
  );
}

export function HomeBlockLoading() {
  return <LoadingStatus label="Cargando…" />;
}

export function HomeBlockEmptyText({ children }: { children: ReactNode }) {
  return <p className="text-base text-muted-foreground">{children}</p>;
}
