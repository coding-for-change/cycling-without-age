import { blocks } from "@/features/blocks";
import { chat } from "@/features/chat";
import { DomainError } from "@/lib/domain-error";

/** A chat between two people is shut for both once either blocked the other. */
export async function isShut(conversationId: string, userId: string) {
  const peerId = await chat.privatePeerOf(conversationId, userId);
  return peerId !== null && (await blocks.isBlockedBetween(userId, peerId));
}

/** Neither side is told why: "someone blocked you" is not ours to pass on. */
export async function assertOpen(conversationId: string, userId: string) {
  if (await isShut(conversationId, userId))
    throw new DomainError("unavailable");
}
