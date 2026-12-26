import { activity } from "@/lib/activity";
import { DomainError, mapping } from "@/lib/domain-error";
import {
  EMBED_HOSTS_PER_DAY,
  EMBED_OTHER_HOST,
  EMBED_USAGE_DAYS,
  embedHost,
  embedInput,
  embedPatch,
} from "./schemas";
import type { EmbedInput, EmbedPatch } from "./schemas";
import {
  countEmbedsOfChapter,
  countEmbedsOfCountry,
  deleteEmbedById,
  findEmbedById,
  findEmbedOwner,
  findEmbeds,
  findPhotoEmbedOf,
  insertEmbed,
  updateEmbedById,
} from "./services/embeds";
import type { EmbedRow } from "./services/embeds";
import {
  countHostsOn,
  deleteViewsBefore,
  findHostView,
  findViewsSince,
  incrementView,
  sumViews,
} from "./services/views";

export type { EmbedRow };

export type EmbedOwner =
  | { scope: "country"; countryId: string }
  | { scope: "chapter"; chapterId: string };

export type EmbedUsage = {
  total: number;
  days: { day: string; views: number }[];
  hosts: { host: string; views: number; lastSeen: string }[];
};

const DAY_MS = 24 * 60 * 60 * 1000;

const dayKey = (at: Date) => at.toISOString().slice(0, 10);
const utcDay = (at: Date) => new Date(`${dayKey(at)}T00:00:00.000Z`);
const usageStart = (now: Date) =>
  new Date(utcDay(now).getTime() - (EMBED_USAGE_DAYS - 1) * DAY_MS);

const ownerOf = (row: {
  scope: EmbedRow["scope"];
  countryId: string | null;
  chapterId: string | null;
}): EmbedOwner | null =>
  row.scope === "country"
    ? row.countryId
      ? { scope: "country", countryId: row.countryId }
      : null
    : row.chapterId
      ? { scope: "chapter", chapterId: row.chapterId }
      : null;

export const getEmbed = (id: string) => findEmbedById(id);

export async function getEmbedOwner(id: string): Promise<EmbedOwner | null> {
  const row = await findEmbedOwner(id);
  return row && ownerOf(row);
}

export async function listEmbeds(
  owners: { countryIds: string[]; chapterIds: string[] },
  now = new Date(),
) {
  const rows = await findEmbeds(owners);
  if (!rows.length) return [];
  const sums = await sumViews(
    rows.map((row) => row.id),
    usageStart(now),
  );
  const views = new Map(sums.map((row) => [row.embedId, row._sum.views ?? 0]));
  return rows.map((row) => ({ ...row, views: views.get(row.id) ?? 0 }));
}

export async function createEmbed(input: EmbedInput, actorUserId: string) {
  const data = embedInput.parse(input);
  const embed = await mapping(
    () => insertEmbed({ ...data, createdByUserId: actorUserId }),
    {
      missingRelation:
        data.scope === "country" ? "unknownCountry" : "unknownChapter",
    },
  );
  await activity.record({
    userId: actorUserId,
    actorUserId,
    embedId: embed.id,
    ...(embed.chapterId ? { chapterId: embed.chapterId } : {}),
    type: "embedCreated",
    payload: { name: embed.name },
  });
  return embed;
}

const PATCHABLE = ["name", "locale", "layout", "showPastPhotos"] as const;

export async function updateEmbed(
  id: string,
  input: EmbedPatch,
  actorUserId: string,
) {
  const patch = embedPatch.parse(input);
  const before = await findEmbedById(id);
  if (!before) throw new DomainError("unknownEmbed");
  const changed = PATCHABLE.filter(
    (field) => patch[field] !== undefined && patch[field] !== before[field],
  );
  if (!changed.length) return before;

  const after = await updateEmbedById(id, patch);
  await activity.recordMany(
    changed.map((field) => ({
      userId: actorUserId,
      actorUserId,
      embedId: id,
      ...(before.chapterId ? { chapterId: before.chapterId } : {}),
      type: "embedUpdated" as const,
      payload: {
        name: after.name,
        field,
        from: String(before[field] ?? ""),
        to: String(after[field] ?? ""),
      },
    })),
  );
  return after;
}

export async function deleteEmbed(id: string, actorUserId: string) {
  const embed = await findEmbedById(id);
  if (!embed) throw new DomainError("unknownEmbed");
  await deleteEmbedById(id);
  await activity.record({
    userId: actorUserId,
    actorUserId,
    ...(embed.chapterId ? { chapterId: embed.chapterId } : {}),
    type: "embedDeleted",
    payload: { name: embed.name },
  });
}

export async function recordView(
  id: string,
  rawHost: unknown,
  now = new Date(),
): Promise<boolean> {
  if (!(await findEmbedOwner(id))) return false;
  const day = utcDay(now);
  const host = embedHost(rawHost);
  const seen = (await findHostView(id, day, host)) !== null;
  if (!seen) await deleteViewsBefore(id, usageStart(now));
  const known =
    seen ||
    host === EMBED_OTHER_HOST ||
    (await countHostsOn(id, day)) < EMBED_HOSTS_PER_DAY;
  return incrementView(id, day, known ? host : EMBED_OTHER_HOST);
}

export async function getUsage(
  id: string,
  now = new Date(),
): Promise<EmbedUsage> {
  const start = usageStart(now);
  const rows = await findViewsSince(id, start);
  const days = new Map<string, number>(
    Array.from({ length: EMBED_USAGE_DAYS }, (_, index) => [
      dayKey(new Date(start.getTime() + index * DAY_MS)),
      0,
    ]),
  );
  const hosts = new Map<string, { views: number; lastSeen: string }>();
  for (const { day, host, views } of rows) {
    const key = dayKey(day);
    days.set(key, (days.get(key) ?? 0) + views);
    const seen = hosts.get(host);
    hosts.set(host, { views: (seen?.views ?? 0) + views, lastSeen: key });
  }
  return {
    total: rows.reduce((sum, row) => sum + row.views, 0),
    days: [...days].map(([day, views]) => ({ day, views })),
    hosts: [...hosts]
      .map(([host, seen]) => ({ host, ...seen }))
      .sort((a, b) => b.views - a.views || a.host.localeCompare(b.host)),
  };
}

export const showsPastPhotos = async (chapterId: string) =>
  (await findPhotoEmbedOf(chapterId)) !== null;

export const countForChapter = (chapterId: string) =>
  countEmbedsOfChapter(chapterId);

export const countForCountry = (countryId: string) =>
  countEmbedsOfCountry(countryId);
