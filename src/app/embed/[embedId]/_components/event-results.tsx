import { io } from "next/cache";
import { dayKey } from "@/lib/calendar";
import { FALLBACK_TIME_ZONE } from "@/lib/time-zone";
import { EMBED_PAST_MONTHS } from "@/features/embeds/schemas";
import { listEmbedMonth, type PublicEmbed } from "@/use-cases/public-embed";
import {
  monthOf,
  shiftMonth,
} from "../../../(member)/_components/calendar/month-grid";
import { filtersOf, loadFeed, mayPage, maySearch } from "../_lib/feed";
import { present } from "../_lib/present";
import { isFiltered, toSearch, type EmbedQuery } from "../_lib/query";
import type { EmbedWords } from "../_lib/words";
import { EmptyResults } from "./empty-results";
import { EventCalendar } from "./event-calendar";
import { EventFeed } from "./event-feed";
import { eventItems } from "./event-items";

export const MONTHS_AHEAD = 12;

type Props = {
  embed: PublicEmbed;
  query: EmbedQuery;
  words: EmbedWords;
  cursor: string | null;
};

export async function EventResults(props: Props) {
  await io();
  const strings = props.words.dict.embed;
  if (!(await maySearch(props.query)) || (props.cursor && !(await mayPage())))
    return (
      <EmptyResults
        reason="busy"
        strings={strings}
      />
    );
  return (props.query.view ?? props.embed.layout) === "calendar" ? (
    <CalendarResults {...props} />
  ) : (
    <FeedResults {...props} />
  );
}

async function FeedResults({ embed, query, words, cursor }: Props) {
  const strings = words.dict.embed;
  const page = await loadFeed(embed, query, cursor);
  if (!page || (!page.events.length && !page.nextCursor))
    return (
      <EmptyResults
        reason={isFiltered(query, false) ? "filtered" : query.tense}
        strings={strings}
      />
    );

  const search = toSearch(query);
  return (
    <EventFeed
      key={`${search}|${cursor ?? ""}|${page.nextCursor ?? ""}`}
      embedId={embed.id}
      search={search}
      cards={(query.view ?? embed.layout) === "cards"}
      cursor={page.nextCursor}
      labels={{
        more: strings.more,
        loading: strings.loading,
        failed: strings.moreFailed,
      }}
    >
      {eventItems({ embed, query, words, events: page.events })}
    </EventFeed>
  );
}

async function CalendarResults({ embed, query, words }: Props) {
  const today = dayKey(
    new Date(),
    embed.chapters[0]?.timeZone ?? FALLBACK_TIME_ZONE,
  );
  const current = monthOf(today);
  const bounds = {
    first: shiftMonth(current, -EMBED_PAST_MONTHS),
    last: shiftMonth(current, MONTHS_AHEAD),
  };
  const asked = query.month ?? current;
  const month = asked < bounds.first || asked > bounds.last ? current : asked;
  const page = await listEmbedMonth(embed.id, {
    ...filtersOf(embed, query),
    month,
  });
  const views = [...(page?.events ?? [])]
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .map((event) => present(event, words, embed.spansTimeZones));

  return (
    <EventCalendar
      embedId={embed.id}
      query={query}
      month={month}
      today={today}
      bounds={bounds}
      views={views}
      words={words}
      showChapter={embed.scope === "country"}
    />
  );
}
