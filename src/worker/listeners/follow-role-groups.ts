import type { Envelope, EventType } from "@/lib/events/catalog";
import { followRoleGroups } from "@/use-cases/chat/follow-role-groups";
import { reviewGroupManagers } from "@/use-cases/chat/review-group-managers";

const ROLE_CHANGES: readonly EventType[] = [
  "chapter.memberJoined",
  "member.invited",
  "member.roleChanged",
  "pilotApplication.decided",
];

export const followsRoleGroups = (type: EventType) =>
  ROLE_CHANGES.includes(type);

/**
 * Whoever may no longer run groups steps down first, so the role sync that
 * follows treats them like any other member instead of racing a second job.
 */
export async function followRoleGroupsListener({ event }: Envelope) {
  if (event.type === "pilotApplication.decided" && !event.approved) return;
  if (
    event.type === "chapter.memberJoined" ||
    event.type === "member.invited" ||
    event.type === "member.roleChanged" ||
    event.type === "pilotApplication.decided"
  ) {
    await reviewGroupManagers(event.userId);
    await followRoleGroups(event.userId, event.chapterId);
  }
}
