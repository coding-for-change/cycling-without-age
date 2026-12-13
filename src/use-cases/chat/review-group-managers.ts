import { chat } from "@/features/chat";
import { profile } from "@/features/profile";
import { chaptersOfGroup, mayRunGroups } from "./group-scope";

/**
 * After any change to what this person may do, they stop managing every group
 * they may no longer run. A group left without a manager stays as it is until
 * an admin of its chapter takes it over; nobody is promoted automatically.
 */
export async function reviewGroupManagers(userId: string) {
  const groups = await chat.listGroupsManagedBy(userId);
  if (!groups.length) return;
  const name = (await profile.getProfile(userId))?.name ?? "";
  for (const group of groups) {
    const allowed = await mayRunGroups(chaptersOfGroup(group), [userId]);
    if (!allowed.has(userId))
      await chat.stepDown(group.conversationId, { userId, name });
  }
}
