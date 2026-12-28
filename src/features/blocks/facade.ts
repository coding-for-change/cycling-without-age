import { publishToUsers } from "@/lib/realtime";
import {
  countBlocksBetween,
  deleteBlock,
  findBlockedBy,
  findBlockersOf,
  findBlocksInvolving,
  upsertBlock,
} from "./services/blocks";

export type BlockedPerson = { id: string; name: string };

/** Open chats of both learn at once whom they may still see online. */
const contactsChanged = (...userIds: string[]) =>
  publishToUsers(userIds, { type: "contacts.changed" });

export const block = async (blockerId: string, blockedId: string) => {
  await upsertBlock(blockerId, blockedId);
  await contactsChanged(blockerId, blockedId);
};

export const unblock = async (blockerId: string, blockedId: string) => {
  await deleteBlock(blockerId, blockedId);
  await contactsChanged(blockerId, blockedId);
};

export const listBlocked = async (
  blockerId: string,
): Promise<BlockedPerson[]> =>
  (await findBlockedBy(blockerId)).map(({ blocked }) => blocked);

/** Whoever blocked the other, neither writes to the other privately. */
export const isBlockedBetween = async (userId: string, otherUserId: string) =>
  (await countBlocksBetween(userId, otherUserId)) > 0;

/** Everyone the user blocked or was blocked by. */
export async function blockedEitherWay(userId: string) {
  const rows = await findBlocksInvolving(userId);
  return new Set(
    rows.map((row) =>
      row.blockerId === userId ? row.blockedId : row.blockerId,
    ),
  );
}

/** The people among `userIds` who do not want to hear from the sender. */
export async function blockersOf(senderId: string, userIds: string[]) {
  if (userIds.length === 0) return new Set<string>();
  const rows = await findBlockersOf(senderId, userIds);
  return new Set(rows.map((row) => row.blockerId));
}
