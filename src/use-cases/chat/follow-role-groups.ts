import { chat } from "@/features/chat";
import { membership } from "@/features/membership";
import { profile } from "@/features/profile";

const ROUNDS = 3;

/**
 * Brings this person's place in every role group of the chapter in line with
 * the roles they hold now. Roles are read again after each change, so a
 * second change that lands meanwhile is not lost to a stale read.
 */
export async function followRoleGroups(userId: string, chapterId: string) {
  const name = (await profile.getProfile(userId))?.name ?? "";
  for (let round = 0; round < ROUNDS; round++) {
    const roles = await membership.getMemberRoles(userId, chapterId);
    const changed = await chat.followRoleChange({
      chapterId,
      userId,
      roles,
      name,
    });
    if (!changed) return;
  }
}
