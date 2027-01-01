import type { Envelope, EventType } from "@/lib/events/catalog";
import { followRoleGroups } from "@/use-cases/chat/follow-role-groups";
import { leaveChapterGroups } from "@/use-cases/chat/leave-chapter-groups";
import { reviewGroupManagers } from "@/use-cases/chat/review-group-managers";

const ROLE_CHANGES: readonly EventType[] = [
  "chapter.memberJoined",
  "member.invited",
  "member.roleChanged",
  "pilotApplication.decided",
];

export const followsRoleGroups = (type: EventType) =>
  ROLE_CHANGES.includes(type);

export async function followRoleGroupsListener({ event }: Envelope) {
  if (event.type === "pilotApplication.decided" && !event.approved) return;
  if (
    event.type === "chapter.memberJoined" ||
    event.type === "member.invited" ||
    event.type === "member.roleChanged" ||
    event.type === "pilotApplication.decided"
  ) {
    if (event.type === "member.roleChanged" && event.change === "remove")
      await leaveChapterGroups(event.userId, event.chapterId);
    await reviewGroupManagers(event.userId);
    await followRoleGroups(event.userId, event.chapterId);
  }
}
