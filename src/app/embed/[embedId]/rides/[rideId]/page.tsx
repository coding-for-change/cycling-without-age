import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";
import type { SearchParams } from "@/lib/search-params";
import { getEmbedEvent } from "@/use-cases/public-embed";
import { EmbedLanguage } from "../../_components/embed-bridge";
import { EmbedPageShell } from "../../_components/embed-page-shell";
import { EmptyResults } from "../../_components/empty-results";
import { EventDetail, EventUnavailable } from "../../_components/event-detail";
import { EmbedDetailSkeleton } from "../../_components/skeletons";
import { mayOpen } from "../../_lib/feed";
import { present } from "../../_lib/present";
import { listHref } from "../../_lib/query";
import { findEmbed, readQuery, requireEmbed } from "../../_lib/request";
import { embedWords } from "../../_lib/words";

type Props = {
  params: Promise<{ embedId: string; rideId: string }>;
  searchParams: Promise<SearchParams>;
};

const RIDE_ID = /^[a-z0-9_-]{1,64}$/i;

export async function generateMetadata({
  params,
}: Pick<Props, "params">): Promise<Metadata> {
  const embed = await findEmbed((await params).embedId);
  return embed ? { title: `${embed.place} · Cycling Without Age` } : {};
}

export default function EmbedRidePage(props: Props) {
  return (
    <EmbedPageShell>
      <Suspense fallback={<EmbedDetailSkeleton />}>
        <EmbedRide {...props} />
      </Suspense>
    </EmbedPageShell>
  );
}

async function EmbedRide({ params, searchParams }: Props) {
  const { embedId, rideId } = await params;
  const embed = await requireEmbed(embedId);
  const { query } = readQuery(await searchParams);
  await io();
  const words = await embedWords(embed.locale);
  const backHref = listHref(embed.id, query);
  if (!(await mayOpen()))
    return (
      <div lang={words.language}>
        <EmbedLanguage language={words.language} />
        <EmptyResults
          reason="busy"
          strings={words.dict.embed}
        />
      </div>
    );
  const event = RIDE_ID.test(rideId)
    ? await getEmbedEvent(embed.id, rideId)
    : null;

  return (
    <div lang={words.language}>
      <EmbedLanguage language={words.language} />
      {event ? (
        <EventDetail
          view={present(event, words, embed.spansTimeZones)}
          backHref={backHref}
          words={words}
        />
      ) : (
        <EventUnavailable
          backHref={backHref}
          strings={words.dict.embed.detail}
        />
      )}
    </div>
  );
}
