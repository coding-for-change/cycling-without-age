import { chat } from "@/features/chat";
import { profile } from "@/features/profile";
import { chaptersOfGroup, mayRunGroups } from "./group-scope";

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
