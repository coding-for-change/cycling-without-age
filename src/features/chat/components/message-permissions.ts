import { EDIT_WINDOW_MS } from "../schemas";
import type { ChatMessageView, ReactionView } from "../schemas";

export type MessagePermissions = {
  react: boolean;
  reply: boolean;
  edit: boolean;
  remove: boolean;
};

export function permissionsFor(
  message: ChatMessageView,
  {
    viewerId,
    frozen,
    canWrite,
    now,
  }: { viewerId: string; frozen: boolean; canWrite: boolean; now: number },
): MessagePermissions {
  const live = message.kind === "text" && message.seq > 0;
  const gone = message.deletedAt !== null;
  const own = message.senderId === viewerId;
  const open = live && !gone && !frozen;
  return {
    react: open,
    reply: open && canWrite,
    edit:
      open &&
      own &&
      now - new Date(message.createdAt).getTime() < EDIT_WINDOW_MS,
    remove: open && own,
  };
}

export function toggledReactions(
  reactions: ReactionView[],
  emoji: string,
  viewerId: string,
): ReactionView[] {
  const existing = reactions.find((reaction) => reaction.emoji === emoji);
  if (!existing) return [...reactions, { emoji, userIds: [viewerId] }];
  const userIds = existing.userIds.includes(viewerId)
    ? existing.userIds.filter((userId) => userId !== viewerId)
    : [...existing.userIds, viewerId];
  return userIds.length === 0
    ? reactions.filter((reaction) => reaction.emoji !== emoji)
    : reactions.map((reaction) =>
        reaction.emoji === emoji ? { emoji, userIds } : reaction,
      );
}
