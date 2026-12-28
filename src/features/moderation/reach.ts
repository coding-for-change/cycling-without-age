import type { AdminScope } from "@/lib/access";

export type ReviewReach = {
  reviewerId: string;
  everywhere: boolean;
  chapterIds: string[];
  countryChapterIds: string[];
};

export function reviewReachOf(
  reviewerId: string,
  scope: AdminScope,
): ReviewReach {
  const countryIds = new Set(scope.countries.map((country) => country.id));
  return {
    reviewerId,
    everywhere: scope.global,
    chapterIds: scope.chapters.map((chapter) => chapter.id),
    countryChapterIds: scope.chapters
      .filter((chapter) => countryIds.has(chapter.countryId))
      .map((chapter) => chapter.id),
  };
}
