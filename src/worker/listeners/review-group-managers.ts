import type { Envelope, EventType } from "@/lib/events/catalog";
import { reviewGroupManagers } from "@/use-cases/chat/review-group-managers";

const RIGHTS_CHANGES: readonly EventType[] = [
  "chapter.memberJoined",
  "member.invited",
  "member.roleChanged",
  "pilotApplication.decided",
  "countryAdmin.removed",
  "superadmin.removed",
];

export const reviewsGroupManagers = (type: EventType) =>
  RIGHTS_CHANGES.includes(type);

export async function reviewGroupManagersListener({ event }: Envelope) {
  if (reviewsGroupManagers(event.type) && "userId" in event)
    await reviewGroupManagers(event.userId);
}
