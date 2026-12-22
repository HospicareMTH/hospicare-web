"use client";

import { PreferenceHorizontalIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";

import type { HomeViewPreference } from "../schemas";
import type { HomeOverview } from "../service";
import type { HomeBlock } from "../tables";
import { HOME_BLOCK_LABELS } from "./home-labels";
import { GuestsInCareBlock, PendingInterviewsBlock } from "./home-lists";
import { saveHomeViewPreference } from "./save-home-view-preference";

const MENU_ITEM_CLASS_NAME = "h-10 text-base";

function PersonalizeMenu({
  availableBlocks,
  preference,
  onChange,
}: {
  availableBlocks: HomeBlock[];
  preference: HomeViewPreference;
  onChange: (preference: HomeViewPreference) => void;
}) {
  function changeBlockVisibility(block: HomeBlock, isVisible: boolean) {
    const otherHiddenBlocks = preference.hiddenBlocks.filter(
      (hiddenBlock) => hiddenBlock !== block,
    );
    onChange({
      ...preference,
      hiddenBlocks: isVisible
        ? otherHiddenBlocks
        : [...otherHiddenBlocks, block],
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className={DIALOG_BUTTON_CLASS_NAME}>
          <HugeiconsIcon
            icon={PreferenceHorizontalIcon}
            data-icon="inline-start"
            aria-hidden="true"
          />
          Personalizar
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-64">
        <DropdownMenuLabel className="text-sm">
          Bloques visibles
        </DropdownMenuLabel>
        {availableBlocks.map((block) => (
          <DropdownMenuCheckboxItem
            key={block}
            checked={!preference.hiddenBlocks.includes(block)}
            onCheckedChange={(isChecked) =>
              changeBlockVisibility(block, isChecked === true)
            }
            onSelect={(event) => event.preventDefault()}
            className={MENU_ITEM_CLASS_NAME}
          >
            {HOME_BLOCK_LABELS[block]}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function HomeEmpty({ message }: { message: string }) {
  return (
    <Empty className="flex-1 rounded-xl border border-dashed border-input/60">
      <EmptyHeader>
        <EmptyMedia
          variant="icon"
          className="size-12 rounded-full text-primary"
        >
          <HugeiconsIcon
            icon={PreferenceHorizontalIcon}
            className="size-6"
            aria-hidden="true"
          />
        </EmptyMedia>
        <EmptyDescription className="text-base text-foreground">
          {message}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function isRevealingBlock(
  previous: HomeViewPreference,
  next: HomeViewPreference,
): boolean {
  return previous.hiddenBlocks.some(
    (block) => !next.hiddenBlocks.includes(block),
  );
}

export function HomeView({ overview }: { overview: HomeOverview }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [preference, setPreference] = useState(overview.preference);
  const { availableBlocks } = overview;
  const visibleBlocks = availableBlocks.filter(
    (block) => !preference.hiddenBlocks.includes(block),
  );
  const isShown = (block: HomeBlock) => visibleBlocks.includes(block);
  const areListsSideBySide =
    isShown("guests_in_care") && isShown("pending_interviews");

  // RF-DAS-03: se muestra el cambio en el acto y se vuelve atrás si no se pudo guardar.
  function changePreference(next: HomeViewPreference) {
    const previous = preference;
    setPreference(next);
    startTransition(async () => {
      const isSaved = await saveHomeViewPreference(next);
      if (!isSaved) {
        setPreference(previous);
        return;
      }
      if (isRevealingBlock(previous, next)) {
        router.refresh();
      }
    });
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      {availableBlocks.length > 0 && (
        <div className="flex justify-end">
          <PersonalizeMenu
            availableBlocks={availableBlocks}
            preference={preference}
            onChange={changePreference}
          />
        </div>
      )}

      {availableBlocks.length === 0 ? (
        <HomeEmpty message="No hay nada para mostrar en el inicio con tus permisos." />
      ) : visibleBlocks.length === 0 ? (
        <HomeEmpty message="Ocultaste todo el inicio. Usá «Personalizar» para volver a mostrar lo que necesites." />
      ) : (
        <div
          className={cn(
            "grid items-start gap-6",
            areListsSideBySide && "lg:grid-cols-2",
          )}
        >
          {isShown("guests_in_care") && (
            <GuestsInCareBlock guests={overview.guestsInCare} />
          )}
          {isShown("pending_interviews") && (
            <PendingInterviewsBlock interviews={overview.pendingInterviews} />
          )}
        </div>
      )}
    </div>
  );
}
