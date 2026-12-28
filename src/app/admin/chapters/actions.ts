"use server";

import { revalidatePath } from "next/cache";
import {
  expirePublicEvents,
  invalidateAccess,
  invalidateAdminScopes,
  invalidateReports,
} from "@/lib/cache-tags";
import { actionFailure } from "@/lib/domain-error";
import { z } from "zod";
import {
  chapters,
  chapterInput,
  chapterUpdateInput,
} from "@/features/chapters";
import {
  requireAdminScope,
  requireCountryAdmin,
  requireCountryAdminOfChapter,
} from "@/lib/auth-guards";
import {
  resolvePlaceFor,
  reversePlace,
  suggestPlaces,
  type PlaceSuggestion,
  type ResolvedPlace,
} from "@/lib/mapbox";
import { withinRateLimit } from "@/lib/rate-limit";
import {
  commitUpload,
  requestUpload,
  uploadCommit,
  uploadRequest,
  withinUploadLimit,
} from "@/lib/storage";
import {
  createChapter,
  deleteChapter,
  updateChapter,
} from "@/use-cases/manage-chapter";

export type ChapterActionResult =
  { ok: true } | { ok: false; error: "slugTaken" | "generic" };

export type ChapterCreated =
  | { ok: true; id: string; slug: string; name: string }
  | { ok: false; error: "slugTaken" | "generic" };

const chapterId = z.string().min(1).max(64);

const failed = (error: unknown) =>
  actionFailure(error, { slugTaken: "slugTaken" });

export async function createChapterAction(
  input: z.input<typeof chapterInput>,
): Promise<ChapterCreated> {
  const parsed = chapterInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic" };
  const session = await requireCountryAdmin(parsed.data.countryId);

  try {
    const chapter = await createChapter({
      input: parsed.data,
      actorUserId: session.user.id,
    });
    revalidatePath("/admin", "layout");
    invalidateReports(chapter.id);
    return { ok: true, id: chapter.id, slug: chapter.slug, name: chapter.name };
  } catch (error) {
    return failed(error);
  } finally {
    invalidateAdminScopes();
  }
}

export async function updateChapterAction(
  id: string,
  input: z.input<typeof chapterUpdateInput>,
): Promise<ChapterActionResult> {
  const parsedId = chapterId.safeParse(id);
  const parsed = chapterUpdateInput.safeParse(input);
  if (!parsedId.success || !parsed.success)
    return { ok: false, error: "generic" };
  const session = await requireCountryAdminOfChapter(parsedId.data);

  try {
    await updateChapter({
      chapterId: parsedId.data,
      input: parsed.data,
      actorUserId: session.user.id,
    });
    revalidatePath("/admin", "layout");
    invalidateReports(parsedId.data);
    expirePublicEvents(parsedId.data);
    return { ok: true };
  } catch (error) {
    return failed(error);
  } finally {
    invalidateAdminScopes();
  }
}

export async function deleteChapterAction(
  id: string,
): Promise<ChapterActionResult> {
  const parsedId = chapterId.safeParse(id);
  if (!parsedId.success) return { ok: false, error: "generic" };
  const session = await requireCountryAdminOfChapter(parsedId.data);

  try {
    await deleteChapter({
      chapterId: parsedId.data,
      actorUserId: session.user.id,
    });
    revalidatePath("/admin", "layout");
    invalidateReports(parsedId.data);
    expirePublicEvents(parsedId.data);
    return { ok: true };
  } catch (error) {
    return failed(error);
  } finally {
    invalidateAdminScopes();
    invalidateAccess({ chapterIds: [parsedId.data] });
  }
}

const SLUG_LIMIT = { max: 60, windowMs: 60_000 };
const SEARCH_LIMIT = { max: 60, windowMs: 60_000 };
const REVERSE_LIMIT = { max: 30, windowMs: 60_000 };

export async function checkSlugAction(
  slug: string,
): Promise<{ available: boolean }> {
  const { session } = await requireAdminScope();
  const parsed = z.string().trim().max(60).safeParse(slug);
  if (!parsed.success) return { available: false };
  if (!withinRateLimit(`slug:${session.user.id}`, SLUG_LIMIT))
    return { available: false };
  return { available: await chapters.isSlugAvailable(parsed.data) };
}

const searchInput = z.object({
  query: z.string().trim().min(3).max(120),
  sessionToken: z.string().uuid(),
  language: z.string().max(8).optional(),
});

export async function suggestChapterPlaces(
  input: unknown,
): Promise<PlaceSuggestion[]> {
  const { session } = await requireAdminScope();
  const parsed = searchInput.safeParse(input);
  if (!parsed.success) return [];
  if (!withinRateLimit(`places:${session.user.id}`, SEARCH_LIMIT)) return [];
  return suggestPlaces(parsed.data.query, parsed.data.sessionToken, {
    language: parsed.data.language,
    types: "address,street,place,poi",
  });
}

export async function resolveChapterPlace(
  input: unknown,
): Promise<ResolvedPlace | null> {
  const { session } = await requireAdminScope();
  return resolvePlaceFor(session.user.id, input);
}

const reverseInput = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  language: z.string().max(8).optional(),
});

export async function reverseChapterPlace(
  input: unknown,
): Promise<ResolvedPlace | null> {
  const { session } = await requireAdminScope();
  const parsed = reverseInput.safeParse(input);
  if (!parsed.success) return null;
  if (!withinRateLimit(`reverse:${session.user.id}`, REVERSE_LIMIT))
    return null;
  const { lat, lng, language } = parsed.data;
  return reversePlace({ lat, lng }, { language });
}

type UploadFailure = { ok: false; error: "generic" | "rateLimited" };

export async function requestChapterBannerUploadAction(
  id: string,
  input: z.input<typeof uploadRequest>,
): Promise<{ ok: true; key: string; url: string } | UploadFailure> {
  const parsedId = chapterId.safeParse(id);
  const parsed = uploadRequest.safeParse(input);
  if (!parsedId.success || !parsed.success)
    return { ok: false, error: "generic" };
  const session = await requireCountryAdminOfChapter(parsedId.data);
  if (!withinUploadLimit(session.user.id))
    return { ok: false, error: "rateLimited" };

  try {
    const staged = await requestUpload(
      session.user.id,
      "chapterBanner",
      parsed.data,
    );
    return { ok: true, ...staged };
  } catch (error) {
    actionFailure(error, {});
    return { ok: false, error: "generic" };
  }
}

export async function commitChapterBannerUploadAction(
  id: string,
  input: z.input<typeof uploadCommit>,
): Promise<{ ok: true; fileId: string } | UploadFailure> {
  const parsedId = chapterId.safeParse(id);
  const parsed = uploadCommit.safeParse(input);
  if (!parsedId.success || !parsed.success)
    return { ok: false, error: "generic" };
  const session = await requireCountryAdminOfChapter(parsedId.data);

  try {
    const file = await commitUpload(
      session.user.id,
      "chapterBanner",
      parsed.data.key,
    );
    return { ok: true, fileId: file.id };
  } catch (error) {
    actionFailure(error, {});
    return { ok: false, error: "generic" };
  }
}
