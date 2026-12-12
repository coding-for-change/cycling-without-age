import { admins } from "@/features/admins";
import { chapters } from "@/features/chapters";
import { membership } from "@/features/membership";
import { isChapterAdmin, runsChatGroups } from "@/lib/access";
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

/**
 * Which of these people may start, manage or take over a group of these
 * chapters: its pilots and admins, the country admins above it and
 * superadmins. Passengers never do.
 */
export async function mayRunGroups(
  chapterIds: string[],
  userIds: string[],
): Promise<Set<string>> {
  const people = [...new Set(userIds)];
  const may = new Set<string>();
  if (!people.length || !chapterIds.length) return may;

  const rolesByChapter = await Promise.all(
    chapterIds.map((chapterId) =>
      membership.getMembersRoles(people, chapterId),
    ),
  );
  for (const userId of people)
    if (rolesByChapter.some((roles) => runsChatGroups(roles.get(userId) ?? [])))
      may.add(userId);

  const rest = people.filter((userId) => !may.has(userId));
  if (!rest.length) return may;

  const countryIds = [
    ...new Set(
      (
        await Promise.all(
          chapterIds.map((chapterId) =>
            chapters.getChapterCountryId(chapterId),
          ),
        )
      ).filter((countryId): countryId is string => countryId !== null),
    ),
  ];
  const countryAdmins = new Set(
    (
      await Promise.all(
        countryIds.map((countryId) => chapters.listCountryAdmins(countryId)),
      )
    ).flatMap((rows) => rows.map((row) => row.userId)),
  );
  const superadmins = await admins.superadminsAmong(
    rest.filter((userId) => !countryAdmins.has(userId)),
  );
  for (const userId of rest)
    if (countryAdmins.has(userId) || superadmins.has(userId)) may.add(userId);
  return may;
}
