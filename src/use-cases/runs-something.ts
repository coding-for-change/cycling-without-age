import { admins } from "@/features/admins";
import { chapters } from "@/features/chapters";
import { membership } from "@/features/membership";

/** Whether someone is an admin of anything: a chapter, a country or it all. */
export async function runsSomething(userId: string) {
  const [memberships, countryIds, superadmin] = await Promise.all([
    membership.listMembershipsOfUser(userId),
    chapters.listCountriesAdministeredBy(userId),
    admins.isSuperadmin(userId),
  ]);
  return (
    superadmin ||
    countryIds.length > 0 ||
    memberships.some((m) => m.roles.includes("admin"))
  );
}
