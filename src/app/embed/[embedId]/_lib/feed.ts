import { headers } from "next/headers";
import { clientIp } from "@/lib/client-ip";
import { withinRateLimit } from "@/lib/rate-limit";
import {
  listEmbedEvents,
  type EmbedEventFilters,
  type PublicEmbed,
} from "@/use-cases/public-embed";
import type { EmbedQuery } from "./query";

const PAGE = 12;
const SEARCH_LIMIT = { max: 40, windowMs: 60_000 };
const PAGE_LIMIT = { max: 60, windowMs: 60_000 };
const DETAIL_LIMIT = { max: 120, windowMs: 60_000 };

export const filtersOf = (
  embed: PublicEmbed,
  query: EmbedQuery,
): EmbedEventFilters => ({
  tense: query.tense,
  seatsOnly: query.seats,
  ...(query.q ? { q: query.q } : {}),
  ...(query.month ? { month: query.month } : {}),
  ...(embed.chapters.some((chapter) => chapter.id === query.chapter)
    ? { chapterId: query.chapter! }
    : {}),
});

const withinLimit = async (
  scope: string,
  limit: { max: number; windowMs: number },
) => withinRateLimit(`${scope}:${clientIp(await headers())}`, limit);

export const mayPage = () => withinLimit("embed-more", PAGE_LIMIT);

export const mayOpen = () => withinLimit("embed-detail", DETAIL_LIMIT);

export async function maySearch(query: EmbedQuery) {
  return !query.q || withinLimit("embed-search", SEARCH_LIMIT);
}

export const loadFeed = (
  embed: PublicEmbed,
  query: EmbedQuery,
  cursor: string | null,
) =>
  listEmbedEvents(embed.id, {
    ...filtersOf(embed, query),
    cursor,
    limit: PAGE,
  });
