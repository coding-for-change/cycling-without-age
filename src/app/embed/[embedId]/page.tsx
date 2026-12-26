import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";
import { EMBED_PAST_MONTHS } from "@/features/embeds/schemas";
import { formatMonthYearLong } from "@/lib/format";
import { formatMessage } from "@/lib/i18n/format";
import type { SearchParams } from "@/lib/search-params";
import { shiftMonth } from "../../(member)/_components/calendar/month-grid";
import { EmbedLanguage } from "./_components/embed-bridge";
import { EmbedNavigation, Results } from "./_components/embed-navigation";
import { EmbedPageShell } from "./_components/embed-page-shell";
import { EventResults, MONTHS_AHEAD } from "./_components/event-results";
import { FilterBar } from "./_components/filter-bar";
import { EmbedListSkeleton, ResultsSkeleton } from "./_components/skeletons";
import { findEmbed, readQuery, requireEmbed } from "./_lib/request";
import { embedWords } from "./_lib/words";

type Props = {
  params: Promise<{ embedId: string }>;
  searchParams: Promise<SearchParams>;
};

export async function generateMetadata({
  params,
}: Pick<Props, "params">): Promise<Metadata> {
  const embed = await findEmbed((await params).embedId);
  return embed ? { title: `${embed.place} · Cycling Without Age` } : {};
}

export default function EmbedPage(props: Props) {
  return (
    <EmbedPageShell>
      <Suspense fallback={<EmbedListSkeleton />}>
        <EmbedList {...props} />
      </Suspense>
    </EmbedPageShell>
  );
}

async function EmbedList({ params, searchParams }: Props) {
  const embed = await requireEmbed((await params).embedId);
  const { query, cursor } = readQuery(await searchParams);
  const words = await embedWords(embed.locale);
  await io();
  const strings = words.dict.embed;
  const current = new Date().toISOString().slice(0, 7);
  const months = Array.from(
    { length: query.tense === "past" ? EMBED_PAST_MONTHS + 1 : MONTHS_AHEAD },
    (_, index) => shiftMonth(current, query.tense === "past" ? -index : index),
  ).map((value) => ({
    value,
    label: formatMonthYearLong(`${value}-01`, words.notation),
  }));

  return (
    <div
      lang={words.language}
      className="flex flex-col gap-4 @min-[30rem]:gap-5"
    >
      <EmbedLanguage language={words.language} />
      <h1 className="text-xl tracking-tight @min-[30rem]:text-2xl">
        {formatMessage(strings.title, { place: embed.place }, words.language)}
      </h1>
      <EmbedNavigation
        embedId={embed.id}
        query={query}
      >
        <FilterBar
          layout={embed.layout}
          chapters={
            embed.scope === "country"
              ? embed.chapters.map(({ id, name }) => ({ id, name }))
              : []
          }
          months={months}
          strings={{
            tense: strings.tense,
            views: strings.views,
            filters: strings.filters,
          }}
        />
        <Results>
          <Suspense fallback={<ResultsSkeleton />}>
            <EventResults
              embed={embed}
              query={query}
              words={words}
              cursor={cursor}
            />
          </Suspense>
        </Results>
      </EmbedNavigation>
    </div>
  );
}
