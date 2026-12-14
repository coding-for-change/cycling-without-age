import { chat } from "@/features/chat";
import { membership } from "@/features/membership";
import { profile } from "@/features/profile";

const ROUNDS = 3;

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
