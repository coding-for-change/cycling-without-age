import type { Envelope, EventType } from "@/lib/events/catalog";
import { reviewGroupManagers } from "@/use-cases/chat/review-group-managers";

const ADMIN_REMOVALS: readonly EventType[] = [
  "countryAdmin.removed",
  "superadmin.removed",
];

export const reviewsGroupManagers = (type: EventType) =>
  ADMIN_REMOVALS.includes(type);

export async function reviewGroupManagersListener({ event }: Envelope) {
  if (reviewsGroupManagers(event.type) && "userId" in event)
    await reviewGroupManagers(event.userId);
}
