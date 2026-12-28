import { blocks } from "@/features/blocks";
import { chat } from "@/features/chat";
import { presence } from "@/lib/realtime";

/** Once either blocked the other, both look offline to each other. */
const withoutBlocked = async (viewerId: string, userIds: string[]) => {
  const blocked = await blocks.blockedEitherWay(viewerId);
  return userIds.filter((userId) => !blocked.has(userId));
};

export const onlineAmong = async (viewerId: string, userIds: string[]) =>
  presence.isOnline(await withoutBlocked(viewerId, userIds));

/** Whose coming and going the viewer's live stream reports. */
export const watchableContactIds = async (viewerId: string) =>
  withoutBlocked(viewerId, await chat.listContactUserIds(viewerId));
