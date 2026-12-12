import { chapters } from "@/features/chapters";
import { isChapterAdmin } from "@/lib/access";
import type { Access } from "@/lib/access";

export const chaptersOfGroup = (group: { chapterId: string | null }) =>
  group.chapterId === null ? [] : [group.chapterId];

export async function administersAny(access: Access, chapterIds: string[]) {
  const countryIds = await Promise.all(
    chapterIds.map((chapterId) => chapters.getChapterCountryId(chapterId)),
  );
  return chapterIds.some((chapterId, index) =>
    isChapterAdmin(access, chapterId, countryIds[index] ?? null),
  );
}
