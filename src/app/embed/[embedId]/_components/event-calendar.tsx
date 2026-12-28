import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  formatLongDateWithWeekday,
  formatMonthYearLong,
  formatWeekday,
} from "@/lib/format";
import { firstDayOfWeek } from "@/lib/calendar";
import { formatMessage } from "@/lib/i18n/format";
import { cn } from "@/lib/utils";
import {
  monthGrid,
  monthOf,
  shiftMonth,
} from "../../../(member)/_components/calendar/month-grid";
import type { EventView } from "../_lib/present";
import { rideHref, type EmbedQuery } from "../_lib/query";
import type { EmbedWords } from "../_lib/words";
import { EventRow } from "./event-card";
import { QueryLink } from "./embed-navigation";

const VISIBLE = 3;

function Entry({ view, href }: { view: EventView; href: string }) {
  return (
    <Link
      href={href}
      prefetch={false}
      className={cn(
        "block rounded-md px-1.25 py-1 text-xs text-ink outline-none hover:bg-mint focus-visible:ring-2 focus-visible:ring-ink",
        view.phase === "past" || view.full ? "bg-grey-tint" : "bg-mint-tint",
      )}
    >
      <span className="block tabular-nums">{view.startTime}</span>
      <span className="line-clamp-2 font-medium wrap-anywhere">
        {view.title}
      </span>
    </Link>
  );
}

export function EventCalendar({
  embedId,
  query,
  month,
  today,
  bounds,
  views,
  words,
  showChapter,
}: {
  embedId: string;
  query: EmbedQuery;
  month: string;
  today: string;
  bounds: { first: string; last: string };
  views: EventView[];
  words: EmbedWords;
  showChapter: boolean;
}) {
  const { dict, language, notation } = words;
  const strings = dict.embed.calendar;
  const weeks = monthGrid(month, firstDayOfWeek(notation));
  const byDay = new Map<string, EventView[]>();
  for (const view of views) {
    if (monthOf(view.day) !== month) continue;
    const list = byDay.get(view.day);
    if (list) list.push(view);
    else byDay.set(view.day, [view]);
  }
  const days = [...byDay.keys()].sort();
  const arrow = (target: string, label: string, Icon: typeof ChevronLeft) =>
    target < bounds.first || target > bounds.last ? (
      <span className="size-11" />
    ) : (
      <Button
        asChild
        variant="ghost"
        className="size-11"
      >
        <QueryLink
          patch={{ month: target }}
          aria-label={label}
        >
          <Icon aria-hidden />
        </QueryLink>
      </Button>
    );
  const entry = (view: EventView) => (
    <li key={view.id}>
      <Entry
        view={view}
        href={rideHref(embedId, view.id, query)}
      />
    </li>
  );

  return (
    <section className="flex flex-col gap-3">
      <header className="flex items-center gap-1.25">
        <h2
          aria-live="polite"
          className="mr-auto text-lg"
        >
          {formatMonthYearLong(`${month}-01`, notation)}
        </h2>
        {month === monthOf(today) ? null : (
          <Button
            asChild
            variant="outline"
            className="h-11"
          >
            <QueryLink patch={{ month: null }}>{strings.today}</QueryLink>
          </Button>
        )}
        {arrow(shiftMonth(month, -1), strings.previous, ChevronLeft)}
        {arrow(shiftMonth(month, 1), strings.next, ChevronRight)}
      </header>

      {days.length ? null : (
        <p className="text-sm text-ink-soft">{strings.emptyMonth}</p>
      )}

      <table className="hidden w-full table-fixed border-collapse @min-[30rem]:table">
        <thead>
          <tr>
            {weeks[0].map((day) => (
              <th
                key={day.key}
                scope="col"
                className="pb-1.25 text-left text-xs font-medium text-ink-soft"
              >
                <abbr
                  title={formatWeekday(day.key, notation)}
                  className="no-underline"
                >
                  {formatWeekday(day.key, notation, "short")}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0].key}>
              {week.map((day) => {
                const list = byDay.get(day.key) ?? [];
                const rest = list.slice(VISIBLE);
                return (
                  <td
                    key={day.key}
                    className={cn(
                      "h-24 border border-line p-1 align-top",
                      !day.inMonth && "bg-canvas-deep",
                    )}
                  >
                    <time
                      dateTime={day.key}
                      aria-current={day.key === today ? "date" : undefined}
                      className={cn(
                        "mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs tabular-nums",
                        day.key === today
                          ? "bg-mint-deep font-bold text-white"
                          : "text-ink-soft",
                      )}
                    >
                      {day.day}
                    </time>
                    {list.length ? (
                      <ul className="flex flex-col gap-1">
                        {list.slice(0, VISIBLE).map(entry)}
                      </ul>
                    ) : null}
                    {rest.length ? (
                      <details className="mt-1 text-xs">
                        <summary className="cursor-pointer rounded-md px-1.25 py-1 text-ink-soft">
                          {formatMessage(
                            strings.moreOnDay,
                            { count: rest.length },
                            language,
                          )}
                        </summary>
                        <ul className="mt-1 flex flex-col gap-1">
                          {rest.map(entry)}
                        </ul>
                      </details>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <ol className="flex flex-col gap-4 @min-[30rem]:hidden">
        {days.map((day) => (
          <li
            key={day}
            className="flex flex-col gap-2"
          >
            <h3 className="text-sm">
              {formatLongDateWithWeekday(day, notation)}
            </h3>
            <ul className="flex flex-col gap-3">
              {byDay.get(day)!.map((view) => (
                <li key={view.id}>
                  <EventRow
                    view={{ ...view, photoIds: [] }}
                    href={rideHref(embedId, view.id, query)}
                    strings={dict.embed.card}
                    showChapter={showChapter}
                  />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
