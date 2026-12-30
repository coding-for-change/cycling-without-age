import { accounts } from "@/features/accounts";
import { admins } from "@/features/admins";
import { chapters } from "@/features/chapters";
import { membership } from "@/features/membership";
import { passengers } from "@/features/passengers";
import { personProfiles } from "@/features/person-profiles";
import { rideRequests } from "@/features/ride-requests";
import { rides } from "@/features/rides";
import { DomainError } from "@/lib/domain-error";
import { serializeError } from "@/lib/observability/errors";
import { logger } from "@/lib/observability/logger";

export type Successor = { chapterId: string; userId: string };

async function placesAdministeredBy(userId: string) {
  const [memberships, countryIds] = await Promise.all([
    membership.listMembershipsOfUser(userId),
    chapters.listCountriesAdministeredBy(userId),
  ]);
  const chapterIds = memberships
    .filter(({ roles }) => roles.includes("admin"))
    .map(({ chapterId }) => chapterId);
  return { chapterIds, countryIds };
}

/**
 * Riders with an account of their own become their own manager first. The
 * riders without one are only deleted when whoever deletes the account named
 * exactly them (`removeRiders`), having been shown them: the schema refuses
 * to delete an account that still manages riders, so the cascade is never
 * silent, and a rider who arrived after the dialog opened is not swept along.
 * An admin can hand a rider over to someone else before, and they then stay.
 *
 * A pilot comes off the rides still ahead first, so those are checked for
 * pilots once more instead of silently running short.
 *
 * Signing in with Apple is revoked at Apple too. When Apple cannot be reached
 * the deletion still goes ahead: nobody is kept from leaving over it.
 *
 * Admins may leave too. `successors` become chapter admins first, and whoever
 * can appoint a new admin hears about each place left without one. Only the
 * last superadmin has to stay (`lastSuperadmin`).
 */
export async function deleteAccount(
  userId: string,
  actorUserId = userId,
  {
    removeRiders = [],
    successors = [],
  }: { removeRiders?: string[]; successors?: Successor[] } = {},
) {
  const [managed, own, administered] = await Promise.all([
    passengers.listPassengersManagedBy(userId),
    passengers.getOwnPassenger(userId),
    placesAdministeredBy(userId),
  ]);
  const goneWith = managed
    .filter((rider) => !rider.userId)
    .map((rider) => rider.id);
  const confirmed = new Set(removeRiders);
  if (
    goneWith.length !== confirmed.size ||
    goneWith.some((id) => !confirmed.has(id))
  )
    throw new DomainError("managesRiders");
  if (await admins.isLastSuperadmin(userId))
    throw new DomainError("lastSuperadmin");

  for (const successor of successors)
    await membership.changeMemberRole({
      ...successor,
      actorUserId,
      change: "promote",
    });

  await passengers.handRidersToTheirOwnAccounts(userId);
  const photos = await personProfiles.listPhotoFilesOf({
    userIds: [userId],
    passengerIds: goneWith,
  });

  const leaving = [...goneWith, ...(own ? [own.id] : [])];
  await rides.cancelUpcomingBookings(leaving, actorUserId);
  await rides.giveUpPilotSeats(userId, actorUserId);
  await rideRequests.withdrawOpenRequests(
    { requesterUserId: userId, passengerIds: leaving },
    actorUserId,
  );
  if (goneWith.length)
    await passengers.removeRidersWithoutAccount(userId, goneWith);
  await passengers.removeOwnPassenger(userId);
  await accounts
    .revokeAppleSignIn(userId)
    .catch((error) =>
      logger.warn(
        { err: serializeError(error), user_id: userId },
        "apple sign-in not revoked",
      ),
    );
  await admins.releaseSuperadminBeforeDeletion(userId);
  await accounts.deleteUser(userId, administered);
  await personProfiles.purgePhotoFiles(photos);
}
