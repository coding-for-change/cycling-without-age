import { CalendarSearch, SearchX, Timer } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import type { Dictionary } from "@/lib/i18n";
import type { EmbedQuery } from "../_lib/query";
import { QueryLink } from "./embed-navigation";

export const CLEARED: Partial<EmbedQuery> = {
  q: "",
  chapter: null,
  month: null,
  seats: false,
};

export function EmptyResults({
  reason,
  strings,
}: {
  reason: "upcoming" | "past" | "filtered" | "busy";
  strings: Dictionary["embed"];
}) {
  const { empty } = strings;
  const icon = { filtered: SearchX, busy: Timer };
  return (
    <EmptyState
      icon={
        reason === "filtered" || reason === "busy"
          ? icon[reason]
          : CalendarSearch
      }
      title={empty[`${reason}Title`]}
      action={
        reason === "filtered" ? (
          <Button
            asChild
            variant="outline"
            className="h-11 px-5"
          >
            <QueryLink patch={CLEARED}>{strings.filters.clear}</QueryLink>
          </Button>
        ) : null
      }
    >
      {empty[reason]}
    </EmptyState>
  );
}
