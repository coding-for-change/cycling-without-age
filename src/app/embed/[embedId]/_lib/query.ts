import { EMBED_LAYOUTS, type EmbedLayout } from "@/features/embeds/schemas";

export const SEARCH_MAX = 80;

export type EmbedQuery = {
  q: string;
  tense: "upcoming" | "past";
  chapter: string | null;
  month: string | null;
  seats: boolean;
  view: EmbedLayout | null;
  preview: boolean;
};

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const ID = /^[a-z0-9_-]{1,64}$/i;

export function parseQuery(params: URLSearchParams): EmbedQuery {
  const month = params.get("month");
  const chapter = params.get("chapter");
  const view = params.get("view");
  return {
    q: (params.get("q") ?? "").trim().slice(0, SEARCH_MAX),
    tense: params.get("tense") === "past" ? "past" : "upcoming",
    chapter: chapter && ID.test(chapter) ? chapter : null,
    month: month && MONTH.test(month) ? month : null,
    seats: params.get("seats") === "1",
    view: EMBED_LAYOUTS.find((layout) => layout === view) ?? null,
    preview: params.get("preview") === "1",
  };
}

export function toSearch(query: EmbedQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.tense === "past") params.set("tense", "past");
  if (query.chapter) params.set("chapter", query.chapter);
  if (query.month) params.set("month", query.month);
  if (query.seats) params.set("seats", "1");
  if (query.view) params.set("view", query.view);
  if (query.preview) params.set("preview", "1");
  const search = params.toString();
  return search ? `?${search}` : "";
}

export const cleared = (query: EmbedQuery): EmbedQuery => ({
  ...query,
  q: "",
  chapter: null,
  month: null,
  seats: false,
});

export const isFiltered = (query: EmbedQuery, calendar: boolean) =>
  Boolean(
    query.q || query.chapter || query.seats || (!calendar && query.month),
  );

export const listHref = (embedId: string, query: EmbedQuery) =>
  `/embed/${embedId}${toSearch(query)}`;

export const rideHref = (embedId: string, rideId: string, query: EmbedQuery) =>
  `/embed/${embedId}/rides/${encodeURIComponent(rideId)}${toSearch(query)}`;
