import { chapters } from "@/features/chapters";
import { isChapterAdmin } from "@/lib/access";
import type { Access } from "@/lib/access";

/**
 * The chapters a group draws its people from. A group belongs to exactly one
 * today; a group spanning several would only change this answer and the
 * rosters read from it.
 */
export const chaptersOfGroup = (group: { chapterId: string | null }) =>
  group.chapterId === null ? [] : [group.chapterId];

/** Whether this viewer administers at least one of these chapters. */
export async function administersAny(access: Access, chapterIds: string[]) {
  const countryIds = await Promise.all(
    chapterIds.map((chapterId) => chapters.getChapterCountryId(chapterId)),
  );
  return chapterIds.some((chapterId, index) =>
    isChapterAdmin(access, chapterId, countryIds[index] ?? null),
  );
}
