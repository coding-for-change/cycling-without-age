import { membership } from "@/features/membership";
import { notifications } from "@/features/notifications";
import { profile } from "@/features/profile";
import type { AdminScope } from "@/lib/access";
import { activity, type ActivityType } from "@/lib/activity";
import { DomainError } from "@/lib/domain-error";
import { publishToUsers } from "@/lib/realtime";
import { runsSomething } from "@/use-cases/runs-something";

export type SuspendingAdmin = { userId: string; scope: AdminScope };

/** An account works in all of a person's chapters, so it takes an admin of all. */
async function runsAllChaptersOf({ scope }: SuspendingAdmin, personId: string) {
  if (scope.global) return true;
  const mine = new Set(scope.chapters.map((chapter) => chapter.id));
  const theirs = await membership.listMembershipsOfUser(personId);
  return theirs.length > 0 && theirs.every((m) => mine.has(m.chapterId));
}

/** Admins are never suspended: their role is taken away first. */
export const maySuspend = async (admin: SuspendingAdmin, personId: string) =>
  personId !== admin.userId &&
  !(await runsSomething(personId)) &&
  (await runsAllChaptersOf(admin, personId));

export const mayReinstate = async (admin: SuspendingAdmin, personId: string) =>
  personId !== admin.userId && (await runsAllChaptersOf(admin, personId));

/** One line per chapter, so the admins of each find it in the history. */
async function recordFor(
  admin: SuspendingAdmin,
  userId: string,
  type: ActivityType,
) {
  const chapters = await membership.listMembershipsOfUser(userId);
  const line = { userId, actorUserId: admin.userId, type };
  await activity.recordMany(
    chapters.length > 0
      ? chapters.map(({ chapterId }) => ({ ...line, chapterId }))
      : [line],
  );
}

export async function suspendAccount(
  admin: SuspendingAdmin,
  { userId, note }: { userId: string; note: string | null },
) {
  if (!(await maySuspend(admin, userId)))
    throw new DomainError("unknownPerson");

  const actorUserId = admin.userId;
  const changed = await profile.suspend({ userId, note, actorUserId });
  await notifications.forgetDevicesOf(userId);
  await publishToUsers([userId], { type: "session.ended" });
  if (changed) await recordFor(admin, userId, "accountSuspended");
}

export async function reinstateAccount(admin: SuspendingAdmin, userId: string) {
  if (!(await mayReinstate(admin, userId)))
    throw new DomainError("unknownPerson");

  if (await profile.reinstate({ userId, actorUserId: admin.userId }))
    await recordFor(admin, userId, "accountReinstated");
}
