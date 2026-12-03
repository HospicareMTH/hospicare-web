"use client";

import {
  ClipboardPlusIcon,
  PreferenceHorizontalIcon,
  UserAdd01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { DIALOG_BUTTON_CLASS_NAME } from "@/components/shared/form-styles";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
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
import type { HomeOverview, WeeklyActivity } from "../service";
import {
  type HomeBlock as HomeBlockKey,
  WEEKLY_ACTIVITY_VIEWS,
  type WeeklyActivityView,
} from "../tables";
import { HomeBlock, HomeBlockLoading } from "./home-block";
import {
  HOME_BLOCK_LABELS,
  WEEKLY_ACTIVITY_KINDS,
  WEEKLY_ACTIVITY_VIEW_LABELS,
} from "./home-labels";
import { GuestsInCareBlock, PendingInterviewsBlock } from "./home-lists";
import { saveHomeViewPreference } from "./save-home-view-preference";
import { WeeklyActivityChart } from "./weekly-activity-chart";

const MENU_ITEM_CLASS_NAME = "h-10 text-base";

function isWeeklyActivityView(value: string): value is WeeklyActivityView {
  return WEEKLY_ACTIVITY_VIEWS.some((view) => view === value);
}

function WeeklyActivityNumbers({ activity }: { activity: WeeklyActivity }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-3">
      {activity.series.map(({ kind, total }) => (
        <li
          key={kind}
          className="flex items-center gap-3 rounded-lg bg-muted px-4 py-3"
        >
          <HugeiconsIcon
            icon={WEEKLY_ACTIVITY_KINDS[kind].icon}
            className="size-5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <span className="flex-1 text-base">
            {WEEKLY_ACTIVITY_KINDS[kind].label}
          </span>
          <span className="text-2xl font-semibold tabular-nums">{total}</span>
        </li>
      ))}
    </ul>
  );
}

function WeeklyActivityBlock({
  activity,
  view,
}: {
  activity: WeeklyActivity | null;
  view: WeeklyActivityView;
}) {
  return (
    <HomeBlock
      id="weekly-activity"
      title={HOME_BLOCK_LABELS.weekly_activity}
      description="Últimos 7 días"
    >
      {activity === null ? (
        <HomeBlockLoading />
      ) : view === "chart" ? (
        <WeeklyActivityChart activity={activity} />
      ) : (
        <WeeklyActivityNumbers activity={activity} />
      )}
    </HomeBlock>
  );
}

function PersonalizeMenu({
  availableBlocks,
  preference,
  onChange,
}: {
  availableBlocks: HomeBlockKey[];
  preference: HomeViewPreference;
  onChange: (preference: HomeViewPreference) => void;
}) {
  function changeBlockVisibility(block: HomeBlockKey, isVisible: boolean) {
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

  function changeWeeklyActivityView(value: string) {
    if (!isWeeklyActivityView(value)) {
      return;
    }
    onChange({ ...preference, weeklyActivityView: value });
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
        {availableBlocks.includes("weekly_activity") && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-sm">
              Ver la actividad en
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={preference.weeklyActivityView}
              onValueChange={changeWeeklyActivityView}
            >
              {WEEKLY_ACTIVITY_VIEWS.map((view) => (
                <DropdownMenuRadioItem
                  key={view}
                  value={view}
                  onSelect={(event) => event.preventDefault()}
                  className={MENU_ITEM_CLASS_NAME}
                >
                  {WEEKLY_ACTIVITY_VIEW_LABELS[view]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </>
        )}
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
  const isShown = (block: HomeBlockKey) => visibleBlocks.includes(block);
  const areListsSideBySide =
    isShown("guests_in_care") && isShown("pending_interviews");
  const hasQuickActions =
    overview.canCreateInterview || overview.canCreateGuest;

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
      {(hasQuickActions || availableBlocks.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          {overview.canCreateInterview && (
            <Button asChild className={DIALOG_BUTTON_CLASS_NAME}>
              <Link href="/admisiones/nueva">
                <HugeiconsIcon
                  icon={ClipboardPlusIcon}
                  data-icon="inline-start"
                  aria-hidden="true"
                />
                Nueva entrevista
              </Link>
            </Button>
          )}
          {overview.canCreateGuest && (
            <Button
              asChild
              variant="outline"
              className={DIALOG_BUTTON_CLASS_NAME}
            >
              <Link href="/huespedes/nuevo">
                <HugeiconsIcon
                  icon={UserAdd01Icon}
                  data-icon="inline-start"
                  aria-hidden="true"
                />
                Nuevo huésped
              </Link>
            </Button>
          )}
          {availableBlocks.length > 0 && (
            <div className="ml-auto">
              <PersonalizeMenu
                availableBlocks={availableBlocks}
                preference={preference}
                onChange={changePreference}
              />
            </div>
          )}
        </div>
      )}

      {availableBlocks.length === 0 ? (
        <HomeEmpty message="No hay nada para mostrar en el inicio con tus permisos." />
      ) : visibleBlocks.length === 0 ? (
        <HomeEmpty message="Ocultaste todo el inicio. Usá «Personalizar» para volver a mostrar lo que necesites." />
      ) : (
        <>
          {isShown("weekly_activity") && (
            <WeeklyActivityBlock
              activity={overview.weeklyActivity}
              view={preference.weeklyActivityView}
            />
          )}
          {(isShown("guests_in_care") || isShown("pending_interviews")) && (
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
                <PendingInterviewsBlock
                  interviews={overview.pendingInterviews}
                />
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
