import { admins } from "@/features/admins";
import { chapters } from "@/features/chapters";
import { membership } from "@/features/membership";
import { profile } from "@/features/profile";
import { adminChapterIds, isSuperAdmin, parseRoles } from "@/lib/access";
import type { Access } from "@/lib/access";

export type ChapterToHandOver = { chapterId: string; chapterName: string };

export type AdminDeparture = {
  isSuperadmin: boolean;
  isLastSuperadmin: boolean;
  administers: string[];
  chaptersWithoutAdmin: string[];
  countriesWithoutAdmin: string[];
  chaptersToHandOver: ChapterToHandOver[];
};

async function describeChapters(userId: string, chapterIds: string[]) {
  if (!chapterIds.length) return [];
  const [administered, members, passkeys] = await Promise.all([
    chapters.getChapters(chapterIds),
    membership.listMembersOfChapters(chapterIds),
    profile.countPasskeys(userId),
  ]);
  const mayAppointAdmins = passkeys > 0;
  return administered.map(({ id, name }) => {
    const others = members.filter(
      (member) => member.organizationId === id && member.userId !== userId,
    );
    return {
      id,
      name,
      hasOtherAdmin: others.some(({ role }) =>
        parseRoles(role).includes("admin"),
      ),
      canBeHandedOver: mayAppointAdmins && others.length > 0,
    };
  });
}

const describeCountries = (userId: string, countryIds: string[]) =>
  Promise.all(
    countryIds.map(async (countryId) => {
      const [country, countryAdmins] = await Promise.all([
        chapters.getCountry(countryId),
        chapters.listCountryAdmins(countryId),
      ]);
      return {
        name: country?.name ?? "",
        hasOtherAdmin: countryAdmins.some((admin) => admin.userId !== userId),
      };
    }),
  );

export async function adminDeparture(
  userId: string,
  access: Access,
): Promise<AdminDeparture> {
  const isSuperadmin = isSuperAdmin(access);
  const [isLastSuperadmin, inChapters, inCountries] = await Promise.all([
    isSuperadmin && admins.isLastSuperadmin(userId),
    describeChapters(userId, adminChapterIds(access)),
    describeCountries(userId, access.countryAdminOf),
  ]);

  const chaptersAlone = inChapters.filter((chapter) => !chapter.hasOtherAdmin);
  const countriesAlone = inCountries.filter(
    (country) => !country.hasOtherAdmin,
  );

  return {
    isSuperadmin,
    isLastSuperadmin,
    administers: [...inChapters, ...inCountries].map(({ name }) => name),
    chaptersWithoutAdmin: chaptersAlone
      .filter(({ canBeHandedOver }) => !canBeHandedOver)
      .map(({ name }) => name),
    countriesWithoutAdmin: countriesAlone.map(({ name }) => name),
    chaptersToHandOver: chaptersAlone
      .filter(({ canBeHandedOver }) => canBeHandedOver)
      .map(({ id, name }) => ({ chapterId: id, chapterName: name })),
  };
}
