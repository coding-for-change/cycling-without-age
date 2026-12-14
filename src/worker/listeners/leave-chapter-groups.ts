import type { Envelope } from "@/lib/events/catalog";
import { leaveChapterGroups } from "@/use-cases/chat/leave-chapter-groups";

export async function leaveChapterGroupsListener({ event }: Envelope) {
  if (event.type === "member.roleChanged" && event.change === "remove")
    await leaveChapterGroups(event.userId, event.chapterId);
}
