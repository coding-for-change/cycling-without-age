import { z } from "zod";
import { locales } from "@/lib/i18n/locales";

export const EMBED_LAYOUTS = ["list", "cards", "calendar"] as const;
export type EmbedLayout = (typeof EMBED_LAYOUTS)[number];

export const EMBED_SCOPES = ["country", "chapter"] as const;
export type EmbedScope = (typeof EMBED_SCOPES)[number];

export const EMBED_LOCALES = locales;
export const EMBED_NAME_MAX = 80;
export const EMBED_PAST_MONTHS = 12;
export const EMBED_USAGE_DAYS = 30;
export const EMBED_HOSTS_PER_DAY = 50;
export const EMBED_OTHER_HOST = "other";

export const embedId = z.string().regex(/^[a-z0-9]{8,64}$/i, "embed id");

const settings = z.object({
  name: z.string().trim().min(1).max(EMBED_NAME_MAX),
  locale: z.enum(EMBED_LOCALES).nullable(),
  layout: z.enum(EMBED_LAYOUTS),
  showPastPhotos: z.boolean(),
});

const createSettings = settings.extend({
  locale: settings.shape.locale.default(null),
  layout: settings.shape.layout.default("list"),
  showPastPhotos: settings.shape.showPastPhotos.default(false),
});

const ownerId = z.string().min(1).max(64);

export const embedInput = z.discriminatedUnion("scope", [
  createSettings
    .extend({ scope: z.literal("country"), countryId: ownerId })
    .strict(),
  createSettings
    .extend({ scope: z.literal("chapter"), chapterId: ownerId })
    .strict(),
]);
export type EmbedInput = z.output<typeof embedInput>;

export const embedPatch = settings.partial().strict();
export type EmbedPatch = z.infer<typeof embedPatch>;

const HOST =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

export const embedHost = (value: unknown): string => {
  if (typeof value !== "string") return EMBED_OTHER_HOST;
  const host = value
    .trim()
    .toLowerCase()
    .replace(/^www\./, "");
  return HOST.test(host) ? host : EMBED_OTHER_HOST;
};
