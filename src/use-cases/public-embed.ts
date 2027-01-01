import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { chapters } from "@/features/chapters";
import {
  EMBED_PAST_MONTHS,
  embedId as embedIdSchema,
  embeds,
} from "@/features/embeds";
import type { EmbedLayout, EmbedScope } from "@/features/embeds";
import {
  PUBLIC_EVENT_SEARCH_MAX,
  PUBLIC_EVENTS_PAGE,
  publicEventMonth,
  publicEventsQuery,
  rides,
} from "@/features/rides";
import type {
  PublicEventRow,
  PublicEventsMonthQuery,
  PublicEventsQuery,
} from "@/features/rides";
import { embedTag, publicEventsCacheTags } from "@/lib/cache-tags";
import { hasLocale, type Locale } from "@/lib/i18n/locales";

export type PublicEmbedChapter = {
  id: string;
  name: string;
  city: string;
  timeZone: string;
};

export type PublicEmbedEvent = {
  id: string;
  title: string | null;
  description: string | null;
  startsAt: Date;
  endsAt: Date;
  locationName: string | null;
  locationAddress: string | null;
  seatsLeft: number | null;
  phase: "upcoming" | "live" | "past";
  photoIds: string[];
  chapter: PublicEmbedChapter;
};

export type PublicEmbed = {
  id: string;
  name: string;
  locale: Locale | null;
  layout: EmbedLayout;
  scope: EmbedScope;
  place: string;
  chapters: PublicEmbedChapter[];
  spansTimeZones: boolean;
};

export type EmbedEventFilters = {
  q?: string;
  tense: "upcoming" | "past";
  chapterId?: string;
  month?: string;
  seatsOnly: boolean;
};

export type EmbedEventPage = {
  events: PublicEmbedEvent[];
  nextCursor: string | null;
};

const EMBED_MONTHS_AHEAD = 24;

const EVENTS_LIFE = { stale: 30, revalidate: 60, expire: 300 };

export const embedPastSince = (now: Date) => {
  const since = new Date(now);
  since.setUTCMonth(since.getUTCMonth() - EMBED_PAST_MONTHS);
  return since;
};

const withinWindow = (month: string, now: Date) => {
  const last = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + EMBED_MONTHS_AHEAD, 1),
  );
  return (
    month >= embedPastSince(now).toISOString().slice(0, 7) &&
    month <= last.toISOString().slice(0, 7)
  );
};

type ResolvedEmbed = PublicEmbed & { showPastPhotos: boolean };

const chapterOf = ({
  id,
  name,
  city,
  timeZone,
}: PublicEmbedChapter): PublicEmbedChapter => ({ id, name, city, timeZone });

async function cachedEmbed(id: string): Promise<ResolvedEmbed | null> {
  "use cache";
  cacheLife(EVENTS_LIFE);
  cacheTag(embedTag(id));

  const embed = await embeds.getEmbed(id);
  if (!embed) return null;
  const rows = embed.countryId
    ? await chapters.listChapters(embed.countryId)
    : embed.chapterId
      ? await chapters.getChapters([embed.chapterId])
      : [];
  if (rows.length) cacheTag(...publicEventsCacheTags(rows.map(({ id }) => id)));

  return {
    id: embed.id,
    name: embed.name,
    locale: embed.locale && hasLocale(embed.locale) ? embed.locale : null,
    layout: embed.layout,
    scope: embed.scope,
    place: embed.country?.name ?? embed.chapter?.name ?? "",
    chapters: rows.map(chapterOf),
    spansTimeZones: new Set(rows.map(({ timeZone }) => timeZone)).size > 1,
    showPastPhotos: embed.showPastPhotos,
  };
}

const resolveEmbed = cache(async (rawId: string) => {
  const parsed = embedIdSchema.safeParse(rawId);
  return parsed.success ? cachedEmbed(parsed.data) : null;
});

async function cachedEvents(query: PublicEventsQuery) {
  "use cache";
  cacheLife(EVENTS_LIFE);
  if (query.chapterIds.length)
    cacheTag(...publicEventsCacheTags(query.chapterIds));
  const now = new Date();
  return rides.listPublicEvents(query, embedPastSince(now), now);
}

async function cachedMonth(query: PublicEventsMonthQuery) {
  "use cache";
  cacheLife(EVENTS_LIFE);
  if (query.chapterIds.length)
    cacheTag(...publicEventsCacheTags(query.chapterIds));
  const now = new Date();
  return rides.listPublicEventsInMonth(query, embedPastSince(now), now);
}

const phaseOf = (
  event: { startsAt: Date; endsAt: Date },
  now: Date,
): PublicEmbedEvent["phase"] =>
  event.endsAt <= now ? "past" : event.startsAt <= now ? "live" : "upcoming";

const toEvent = (
  row: PublicEventRow,
  embed: ResolvedEmbed,
  now: Date,
): PublicEmbedEvent => {
  const phase = phaseOf(row, now);
  const past = phase === "past";
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    locationName: row.locationName,
    locationAddress: row.locationAddress,
    seatsLeft: past ? null : rides.seatsLeft(row),
    phase,
    photoIds:
      past && !embed.showPastPhotos
        ? []
        : row.photos.map(({ fileId }) => fileId),
    chapter: chapterOf(row.chapter),
  };
};

const filterInput = z.object({
  q: z
    .string()
    .transform((q) => q.trim().slice(0, PUBLIC_EVENT_SEARCH_MAX).trim())
    .transform((q) => q || undefined)
    .optional()
    .catch(undefined),
  tense: z.enum(["upcoming", "past"]).catch("upcoming"),
  chapterId: z.string().min(1).max(64).optional().catch(undefined),
  month: publicEventMonth.optional().catch(undefined),
  seatsOnly: z.boolean().catch(false),
  cursor: publicEventsQuery.shape.cursor.catch(null),
  limit: publicEventsQuery.shape.limit.catch(PUBLIC_EVENTS_PAGE),
});

const chapterIdsIn = (embed: PublicEmbed, chapterId: string | undefined) =>
  embed.chapters
    .map(({ id }) => id)
    .filter((id) => !chapterId || id === chapterId);

export async function getPublicEmbed(
  embedId: string,
): Promise<PublicEmbed | null> {
  const embed = await resolveEmbed(embedId);
  if (!embed) return null;
  return {
    id: embed.id,
    name: embed.name,
    locale: embed.locale,
    layout: embed.layout,
    scope: embed.scope,
    place: embed.place,
    chapters: embed.chapters,
    spansTimeZones: embed.spansTimeZones,
  };
}

export async function listEmbedEvents(
  embedId: string,
  input: EmbedEventFilters & { cursor?: string | null; limit?: number },
): Promise<EmbedEventPage | null> {
  const embed = await resolveEmbed(embedId);
  if (!embed) return null;
  const { chapterId, ...filters } = filterInput.parse(input);
  if (filters.month && !withinWindow(filters.month, new Date()))
    return { events: [], nextCursor: null };
  const query = { ...filters, chapterIds: chapterIdsIn(embed, chapterId) };

  const cacheable = !filters.q && !filters.cursor;
  const { events, nextCursor } = cacheable
    ? await cachedEvents(query)
    : await rides.listPublicEvents(query, embedPastSince(new Date()));
  const now = new Date();
  return {
    events: events
      .map((row) => toEvent(row, embed, now))
      .filter(({ phase }) => (phase === "past") === (filters.tense === "past")),
    nextCursor,
  };
}

export async function listEmbedMonth(
  embedId: string,
  input: EmbedEventFilters & { month: string },
): Promise<{ events: PublicEmbedEvent[] } | null> {
  const embed = await resolveEmbed(embedId);
  if (!embed) return null;
  const { chapterId, q, month, seatsOnly } = filterInput.parse(input);
  if (!month || !withinWindow(month, new Date())) return { events: [] };
  const query = {
    chapterIds: chapterIdsIn(embed, chapterId),
    q,
    month,
    seatsOnly,
  };

  const rows = q
    ? await rides.listPublicEventsInMonth(query, embedPastSince(new Date()))
    : await cachedMonth(query);
  const now = new Date();
  return { events: rows.map((row) => toEvent(row, embed, now)) };
}

const rideIdInput = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export async function getEmbedEvent(
  embedId: string,
  rideId: string,
): Promise<PublicEmbedEvent | null> {
  const parsed = rideIdInput.safeParse(rideId);
  const embed = await resolveEmbed(embedId);
  if (!embed || !parsed.success) return null;
  const now = new Date();
  const row = await rides.getPublicEventInScope(
    parsed.data,
    chapterIdsIn(embed, undefined),
    embedPastSince(now),
    now,
  );
  return row && toEvent(row, embed, now);
}
