"use client";

import { CalendarDays, LayoutGrid, List } from "lucide-react";
import type { EmbedLayout } from "@/features/embeds/schemas";
import { cn } from "@/lib/utils";
import type { EmbedQuery } from "../_lib/query";
import { QueryLink, useEmbedNavigation } from "./embed-navigation";

const ICONS = { list: List, cards: LayoutGrid, calendar: CalendarDays };

const OPTION =
  "flex min-h-9 items-center justify-center gap-1.25 rounded-lg text-sm font-medium text-ink-soft outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ink aria-[current=true]:bg-paper aria-[current=true]:text-ink aria-[current=true]:shadow-xs";

export function LayoutSwitch({
  layout,
  labels,
}: {
  layout: EmbedLayout;
  labels: Record<EmbedLayout | "label", string>;
}) {
  const { query } = useEmbedNavigation();
  const active = query.view ?? layout;
  const patchOf = (view: EmbedLayout): Partial<EmbedQuery> => ({
    view: view === layout ? null : view,
    ...(view === "calendar" || active === "calendar" ? { month: null } : {}),
  });

  return (
    <nav
      aria-label={labels.label}
      className="flex rounded-xl bg-canvas-deep p-0.5"
    >
      {(["list", "cards", "calendar"] as const).map((view) => {
        const Icon = ICONS[view];
        return (
          <QueryLink
            key={view}
            patch={patchOf(view)}
            aria-current={view === active}
            aria-label={labels[view]}
            title={labels[view]}
            className={cn(OPTION, "w-8.5 @min-[30rem]:w-10")}
          >
            <Icon
              aria-hidden
              className="size-4"
            />
          </QueryLink>
        );
      })}
    </nav>
  );
}

export function TenseSwitch({
  labels,
}: {
  labels: Record<"label" | "upcoming" | "past", string>;
}) {
  const { query } = useEmbedNavigation();
  return (
    <nav
      aria-label={labels.label}
      className="flex flex-1 rounded-xl @min-[30rem]:flex-none bg-canvas-deep p-0.5"
    >
      {(["upcoming", "past"] as const).map((tense) => (
        <QueryLink
          key={tense}
          patch={{
            tense,
            month: null,
            ...(tense === "past" ? { seats: false } : {}),
          }}
          aria-current={tense === query.tense}
          className={cn(OPTION, "flex-1 px-1.25 @min-[30rem]:px-4")}
        >
          {labels[tense]}
        </QueryLink>
      ))}
    </nav>
  );
}
