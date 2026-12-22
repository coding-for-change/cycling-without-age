import { chat } from "@/features/chat";
import { rides } from "@/features/rides";
import type { EventOf } from "@/lib/events/catalog";
import { syncRideChat } from "./ride-chat";

/**
 * Someone demoted or removed in a chapter keeps their rows on its rides, but
 * no longer belongs on them. Every ride chat of the chapter they are in is
 * brought back in step with its ride (`chat`), which drops a former pilot or
 * admin and keeps whoever still belongs, and someone removed altogether
 * leaves the chapter's groups as well. A pilot's seats are empty again, so
 * each ride still ahead notes it in its history and is checked for pilots
 * once more (`rides`). That write is one transaction and comes last, so a
 * retry after a failed chat never notes a ride twice.
 */
export async function leaveRideCrews({
  chapterId,
  userId,
  actorUserId,
  change,
  roles,
}: EventOf<"member.roleChanged">) {
  if (change === "promote") return;
  for (const rideId of await chat.listRideChatsOf(userId, chapterId))
    await syncRideChat(rideId);
  if (!roles.length)
    for (const conversationId of await chat.listGroupChatsOf(userId, chapterId))
      await chat.leaveGroup({ conversationId, userId });
  if (!roles.includes("pilot"))
    await rides.vacatePilotSeats(userId, chapterId, actorUserId);
}
