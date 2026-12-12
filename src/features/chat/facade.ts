import type { Prisma } from "@/generated/prisma";
import { DomainError, isUniqueViolation } from "@/lib/domain-error";
import { transaction } from "@/lib/events";
import {
  decryptText,
  encryptText,
  generateDek,
  unwrapDekCached,
  wrapDek,
} from "@/lib/crypto/chat-cipher";
import { conversationChannel, publish, publishToUsers } from "@/lib/realtime";
import type { ConversationPatch } from "@/lib/realtime/events";
import {
  CONVERSATION_PAGE_SIZE,
  EDIT_WINDOW_MS,
  GROUP_ANNOUNCEMENT_THRESHOLD,
  GROUP_MAX_MANAGERS,
  GROUP_MAX_MEMBERS,
  MAX_MESSAGE_CHARS,
  MESSAGE_PAGE_SIZE,
  createGroupInput,
  deleteMessageInput,
  groupTitle,
  editMessageInput,
  getOrCreateDirectInput,
  markReadInput,
  muteInput,
  sendMessageInput,
  systemMeta,
  toggleReactionInput,
} from "./schemas";
import { chapterRole } from "@/lib/access";
import type { ChapterRole } from "@/lib/access";
import type {
  ChatMessageView,
  ConversationSummary,
  CreateGroupInput,
  DeleteMessageInput,
  EditMessageInput,
  GetOrCreateDirectInput,
  MarkReadInput,
  MemberView,
  MuteInput,
  ReactionView,
  SendMessageInput,
  SystemMeta,
  ToggleReactionInput,
} from "./schemas";
import {
  deleteEmptyConversations,
  findConversationByDirectKey,
  findConversationByRideId,
  findConversationById,
  findConversationWithCounts,
  findConversationsInScope,
  findRideIdsOfMemberChats,
  findRoleGroupsOfChapter,
  insertConversation,
  lockConversation,
  stampAnnouncementOnly,
  stampFollowsRole,
  stampTitle,
  stampFrozenAt,
  stampLastMessage,
} from "./services/conversations";
import {
  countUnreadMemberships,
  deleteConversationMember,
  deleteConversationMembers,
  deleteOptOuts,
  stampViaRole,
  insertConversationMembers,
  findContactUserIds,
  findConversationMember,
  findMemberUserIds,
  findManagedGroups,
  findMembersOfConversation,
  findMembershipOfUser,
  findMembershipsChangedSince,
  findMembershipsOfUser,
  hasOptedOut,
  insertOptOut,
  stampLastRead,
  stampMemberRole,
  stampMutedUntil,
} from "./services/members";
import {
  deleteMessagesOlderThan,
  deleteReaction,
  findMessageByClientId,
  findMessageById,
  findMessages,
  findMessagesByIds,
  findReaction,
  findReactionsOfMessage,
  insertMessage,
  insertReaction,
  stampMessageDeleted,
  stampMessageEdited,
} from "./services/messages";

const CONTACT_LIMIT = 2000;
/** The one who starts a group plus as many others as it may hold, as at creation. */
const GROUP_MAX_TOTAL = GROUP_MAX_MEMBERS + 1;
const MEMBER_VIEW_LIMIT = 200;
const PRUNE_BATCH = 1000;
const TYPING_WINDOW_MS = 5_000;
const EMPTY_BODY = new Uint8Array(0);

type ConversationRow = NonNullable<
  Awaited<ReturnType<typeof findConversationWithCounts>>
>;
type MembershipRow = NonNullable<
  Awaited<ReturnType<typeof findMembershipOfUser>>
>;
type MessageRow = Awaited<ReturnType<typeof findMessagesByIds>>[number];

const iso = (date: Date | null) => (date === null ? null : date.toISOString());

const buffer = (bytes: Uint8Array) => Buffer.from(bytes);

const dekOf = (conversation: { dek: Uint8Array; keyVersion: number }) =>
  unwrapDekCached(buffer(conversation.dek), conversation.keyVersion);

const bodyText = (
  message: { kind: string; body: Uint8Array; deletedAt: Date | null },
  dek: Buffer,
  conversationId: string,
) =>
  message.deletedAt !== null || message.body.length === 0
    ? ""
    : decryptText(dek, buffer(message.body), conversationId);

const toReactions = (
  rows: { emoji: string; userId: string }[],
): ReactionView[] => {
  const grouped = new Map<string, string[]>();
  for (const row of rows) {
    const users = grouped.get(row.emoji);
    if (users) users.push(row.userId);
    else grouped.set(row.emoji, [row.userId]);
  }
  return [...grouped].map(([emoji, userIds]) => ({ emoji, userIds }));
};

const toMessageView = (row: MessageRow, dek: Buffer): ChatMessageView => {
  const meta = systemMeta.safeParse(row.meta);
  return {
    id: row.id,
    conversationId: row.conversationId,
    seq: row.seq,
    senderId: row.senderId,
    kind: row.kind,
    text: bodyText(row, dek, row.conversationId),
    meta: meta.success ? meta.data : null,
    replyTo: row.replyTo
      ? {
          id: row.replyTo.id,
          senderId: row.replyTo.senderId,
          text: bodyText(row.replyTo, dek, row.conversationId),
        }
      : null,
    clientId: row.clientId,
    editedAt: iso(row.editedAt),
    deletedAt: iso(row.deletedAt),
    createdAt: row.createdAt.toISOString(),
    reactions: toReactions(row.reactions),
  };
};

const loadLastMessages = async (conversations: ConversationRow[]) => {
  const ids = conversations
    .map((conversation) => conversation.lastMessageId)
    .filter((id): id is string => id !== null);
  const views = new Map<string, ChatMessageView>();
  if (ids.length === 0) return views;

  const deks = new Map(
    conversations.map((conversation) => [conversation.id, dekOf(conversation)]),
  );
  for (const row of await findMessagesByIds(ids)) {
    const dek = deks.get(row.conversationId);
    if (dek) views.set(row.conversationId, toMessageView(row, dek));
  }
  return views;
};

const toScopedSummary = (
  conversation: ConversationRow,
  viewerId: string | null,
  lastMessage: ChatMessageView | null,
): Omit<ConversationSummary, "me"> => ({
  id: conversation.id,
  kind: conversation.kind,
  origin: conversation.origin,
  title: conversation.title,
  chapterId: conversation.chapterId,
  announcementOnly: conversation.announcementOnly,
  frozenAt: iso(conversation.frozenAt),
  lastSeq: conversation.lastSeq,
  lastMessageAt: iso(conversation.lastMessageAt),
  otherUserId:
    viewerId !== null && conversation.kind === "direct"
      ? (conversation.members.find((member) => member.userId !== viewerId)
          ?.userId ?? null)
      : null,
  memberCount: conversation._count.members,
  followsRole: chapterRole.safeParse(conversation.followsRole).data ?? null,
  lastMessage,
});

const toSummary = (
  membership: MembershipRow,
  lastMessage: ChatMessageView | null,
): ConversationSummary => ({
  ...toScopedSummary(membership.conversation, membership.userId, lastMessage),
  me: {
    role: membership.role,
    lastReadSeq: membership.lastReadSeq,
    mutedUntil: iso(membership.mutedUntil),
  },
});

const toSummaries = async (memberships: MembershipRow[]) => {
  const lastMessages = await loadLastMessages(
    memberships.map((membership) => membership.conversation),
  );
  return memberships.map((membership) =>
    toSummary(membership, lastMessages.get(membership.conversationId) ?? null),
  );
};

const toMemberView = (member: {
  userId: string;
  role: MemberView["role"];
  lastReadSeq: number;
  joinedAt: Date;
  viaRole: boolean;
  mutedUntil: Date | null;
}): MemberView => ({
  userId: member.userId,
  role: member.role,
  lastReadSeq: member.lastReadSeq,
  joinedAt: member.joinedAt.toISOString(),
  viaRole: member.viaRole,
  mutedUntil: iso(member.mutedUntil),
});

const requireConversation = async (
  conversationId: string,
  db?: Prisma.TransactionClient,
) => {
  const conversation = await findConversationById(conversationId, db);
  if (!conversation) throw new DomainError("unknownConversation");
  return conversation;
};

const requireMembership = async (
  conversationId: string,
  userId: string,
  db?: Prisma.TransactionClient,
) => {
  const membership = await findConversationMember(conversationId, userId, db);
  if (!membership) throw new DomainError("notMember");
  return membership;
};

const appendSystemMessage = async (
  conversation: { id: string; lastSeq: number },
  meta: SystemMeta,
  db: Prisma.TransactionClient,
  body: Uint8Array = EMPTY_BODY,
) => {
  const seq = conversation.lastSeq + 1;
  const row = await insertMessage(
    {
      conversationId: conversation.id,
      seq,
      senderId: null,
      kind: "system",
      body,
      meta: meta as unknown as Prisma.InputJsonObject,
    },
    db,
  );
  await stampLastMessage(
    conversation.id,
    { lastSeq: seq, lastMessageId: row.id, lastMessageAt: row.createdAt },
    db,
  );
  return row;
};

const readSummary = async (conversationId: string, userId: string) => {
  const summary = await getConversation(conversationId, userId);
  if (!summary) throw new DomainError("notMember");
  return summary;
};

export async function getOrCreateDirect(input: GetOrCreateDirectInput) {
  const { userIds, chapterId, createdByUserId } =
    getOrCreateDirectInput.parse(input);
  const directKey = [...userIds].sort().join("_");

  const existing = await findConversationByDirectKey(directKey);
  if (existing) {
    return {
      conversation: await readSummary(existing.id, createdByUserId),
      created: false,
    };
  }

  const { wrapped, keyVersion } = wrapDek(generateDek());
  try {
    const created = await insertConversation({
      kind: "direct",
      chapterId,
      createdByUserId,
      directKey,
      dek: wrapped,
      keyVersion,
      members: userIds.map((userId) => ({ userId, role: "member" as const })),
    });
    await publishToUsers([...userIds], {
      type: "conversation.created",
      conversationId: created.id,
    });
    return {
      conversation: await readSummary(created.id, createdByUserId),
      created: true,
    };
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const raced = await findConversationByDirectKey(directKey);
    if (!raced) throw error;
    return {
      conversation: await readSummary(raced.id, createdByUserId),
      created: false,
    };
  }
}

export async function createGroup(input: CreateGroupInput) {
  const {
    title,
    chapterId,
    createdByUserId,
    memberUserIds,
    followsRole,
    roleMemberUserIds,
    announcementOnly,
  } = createGroupInput.parse(input);
  const { wrapped, keyVersion } = wrapDek(generateDek());
  const viaRole = new Set(roleMemberUserIds);

  const created = await insertConversation({
    kind: "group",
    title,
    chapterId,
    createdByUserId,
    dek: wrapped,
    keyVersion,
    followsRole,
    announcementOnly:
      announcementOnly ||
      memberUserIds.length + 1 > GROUP_ANNOUNCEMENT_THRESHOLD,
    members: [
      {
        userId: createdByUserId,
        role: "owner" as const,
        viaRole: viaRole.has(createdByUserId),
      },
      ...memberUserIds.map((userId) => ({
        userId,
        role: "member" as const,
        viaRole: viaRole.has(userId),
      })),
    ],
  });

  await publishToUsers([createdByUserId, ...memberUserIds], {
    type: "conversation.created",
    conversationId: created.id,
  });
  return readSummary(created.id, createdByUserId);
}

export type RoleChange = {
  chapterId: string;
  userId: string;
  roles: ChapterRole[];
  name: string;
};

/**
 * A group tied to a role takes in whoever gains the role and lets go of
 * whoever it took in that way once they lose it. People added by hand stay
 * while they belong to the chapter, its managers always stay, and someone who
 * left or was removed is not brought back. Says whether anything changed, so
 * a caller can read the roles again and settle a race.
 */
export async function followRoleChange(change: RoleChange): Promise<boolean> {
  let changed = false;
  for (const group of await findRoleGroupsOfChapter(change.chapterId)) {
    const role = chapterRole.safeParse(group.followsRole);
    if (!role.success) continue;
    if (await followRoleIn(group.id, role.data, change)) changed = true;
  }
  return changed;
}

async function followRoleIn(
  conversationId: string,
  role: ChapterRole,
  { userId, roles, name }: RoleChange,
) {
  const holdsRole = roles.includes(role);
  const inChapter = roles.length > 0;

  const change = await transaction(async (tx) => {
    await lockConversation(conversationId, tx);
    const conversation = await requireConversation(conversationId, tx);
    if (conversation.frozenAt) return null;
    const member = await findConversationMember(conversationId, userId, tx);

    if (holdsRole && !member) {
      if (await hasOptedOut(conversationId, userId, tx)) return null;
      const count = (await findMemberUserIds(conversationId, tx)).length;
      if (count >= GROUP_MAX_TOTAL) return null;
      await insertConversationMembers(
        conversationId,
        [{ userId, role: "member", viaRole: true }],
        tx,
      );
      const announcing =
        !conversation.announcementOnly &&
        count + 1 > GROUP_ANNOUNCEMENT_THRESHOLD;
      if (announcing) await stampAnnouncementOnly(conversationId, true, tx);
      return { joined: true, announcing };
    }

    const leaves =
      member !== null &&
      member.role !== "owner" &&
      (member.viaRole ? !holdsRole : !inChapter);
    if (!leaves) return null;
    await deleteConversationMember(conversationId, userId, tx);
    return { joined: false, announcing: false };
  });
  if (!change) return false;

  const memberIds = await findMemberUserIds(conversationId);
  const added = change.joined ? [userId] : [];
  const removed = change.joined ? [] : [userId];
  await announceMemberChanges(conversationId, memberIds, added, removed);
  if (change.announcing)
    await publishToUsers(memberIds, {
      type: "conversation.updated",
      conversationId,
      patch: { announcementOnly: true },
    });
  await markComingsAndGoings(
    conversationId,
    memberIds,
    new Map([[userId, name]]),
    added,
    removed,
  );
  return true;
}

export type RideChat = {
  chapterId: string;
  title: string | null;
  memberUserIds: string[];
  ownerUserIds: string[];
  marksComingsAndGoings: boolean;
};

export type RideConversationInput = {
  rideId: string;
  /**
   * The ride's chat as it should be right now, or null when it should not be
   * open (yet). `open` says whether the chat already exists.
   */
  load: (open: boolean) => Promise<RideChat | null>;
  namesOf: (userIds: string[]) => Promise<Map<string, string>>;
};

const RIDE_CHAT_ROUNDS = 5;

const rideMembers = (ride: RideChat | null) =>
  [...new Set(ride?.memberUserIds ?? [])].slice(0, GROUP_MAX_MEMBERS);

const crowded = (ride: RideChat, memberUserIds: string[]) =>
  ride.ownerUserIds.length > 0 &&
  memberUserIds.length > GROUP_ANNOUNCEMENT_THRESHOLD;

/**
 * A ride's chat is the ride's own group: whoever is on the ride and the
 * chapter's admins. Its members and owners follow the ride rather than
 * anyone's choice, so it may hold fewer people than a group someone makes by
 * hand; past a group's cap it keeps the first the ride names. A chat with
 * owners turns to announcements once it outgrows a conversation, as a group
 * made by hand does. Called again after every change on the ride, it adds
 * whoever joined and removes whoever left.
 */
export async function syncRideConversation(
  input: RideConversationInput,
): Promise<string | null> {
  const existing = await findConversationByRideId(input.rideId);
  const conversationId = existing?.id ?? (await openRideConversation(input));
  if (!conversationId) return null;
  await followRide(conversationId, input);
  return conversationId;
}

async function openRideConversation(input: RideConversationInput) {
  const ride = await input.load(false);
  const memberUserIds = rideMembers(ride);
  if (!ride || !memberUserIds.length) return null;
  const owners = new Set(ride.ownerUserIds);
  const { wrapped, keyVersion } = wrapDek(generateDek());
  try {
    const created = await insertConversation({
      kind: "group",
      origin: "ride",
      rideId: input.rideId,
      title: ride.title?.slice(0, 120) ?? null,
      chapterId: ride.chapterId,
      createdByUserId: null,
      dek: wrapped,
      keyVersion,
      announcementOnly: crowded(ride, memberUserIds),
      members: memberUserIds.map((userId) => ({
        userId,
        role: owners.has(userId) ? ("owner" as const) : ("member" as const),
      })),
    });
    await publishToUsers(memberUserIds, {
      type: "conversation.created",
      conversationId: created.id,
    });
    return created.id;
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    return (await findConversationByRideId(input.rideId))?.id ?? null;
  }
}

/**
 * Two syncs for one ride may read its roster in one order and write it in the
 * other. Whoever changed the members reads the roster again and writes once
 * more, until a read finds nothing left to change: the last writer always
 * checks its write against a roster read after it. The roster is read outside
 * the lock, so a sync waiting for it holds no second connection.
 */
async function followRide(
  conversationId: string,
  input: RideConversationInput,
) {
  for (let round = 0; round < RIDE_CHAT_ROUNDS; round++) {
    const ride = await input.load(true);
    if (!ride) return;
    const memberUserIds = rideMembers(ride);
    const owners = new Set(ride.ownerUserIds);
    const roleOf = (userId: string) =>
      owners.has(userId) ? ("owner" as const) : ("member" as const);
    const change = await transaction(async (tx) => {
      await lockConversation(conversationId, tx);
      const conversation = await requireConversation(conversationId, tx);
      const current = await findMembersOfConversation(conversationId, tx);
      const have = new Set(current.map((member) => member.userId));
      const want = new Set(memberUserIds);
      const added = memberUserIds.filter((userId) => !have.has(userId));
      const removed = current
        .filter((member) => !want.has(member.userId))
        .map((member) => member.userId);
      const recast = current.filter(
        (member) =>
          want.has(member.userId) && member.role !== roleOf(member.userId),
      );
      const announcing =
        !conversation.announcementOnly && crowded(ride, memberUserIds);
      if (added.length)
        await insertConversationMembers(
          conversationId,
          added.map((userId) => ({ userId, role: roleOf(userId) })),
          tx,
        );
      if (removed.length)
        await deleteConversationMembers(conversationId, removed, tx);
      for (const role of ["owner", "member"] as const) {
        const userIds = recast
          .filter((member) => roleOf(member.userId) === role)
          .map((member) => member.userId);
        if (userIds.length)
          await stampMemberRole(conversationId, userIds, role, tx);
      }
      if (announcing) await stampAnnouncementOnly(conversationId, true, tx);
      return { added, removed, recast: recast.length > 0, announcing };
    });
    const { added, removed } = change;
    if (
      !added.length &&
      !removed.length &&
      !change.recast &&
      !change.announcing
    )
      return;
    if (added.length || removed.length)
      await announceMemberChanges(
        conversationId,
        memberUserIds,
        added,
        removed,
      );
    if (change.announcing)
      await publishToUsers(memberUserIds, {
        type: "conversation.updated",
        conversationId,
        patch: { announcementOnly: true },
      });
    if (ride.marksComingsAndGoings && (added.length || removed.length))
      await markComingsAndGoings(
        conversationId,
        memberUserIds,
        await input.namesOf([...added, ...removed]),
        added,
        removed,
      );
  }
}

/**
 * Whoever joins or leaves is named in the chat as they were then, sealed like
 * any message, so the line still reads right once they are gone.
 */
async function markComingsAndGoings(
  conversationId: string,
  memberIds: string[],
  names: Map<string, string>,
  added: string[],
  removed: string[],
) {
  const lines = [
    ...added.map((userId) => ({ type: "joined" as const, userId })),
    ...removed.map((userId) => ({ type: "departed" as const, userId })),
  ];
  const messages = await transaction(async (tx) => {
    await lockConversation(conversationId, tx);
    const conversation = await requireConversation(conversationId, tx);
    const dek = dekOf(conversation);
    let lastSeq = conversation.lastSeq;
    const views: ChatMessageView[] = [];
    for (const { type, userId } of lines) {
      const name = names.get(userId);
      const row = await appendSystemMessage(
        { id: conversationId, lastSeq },
        { type, actorUserId: userId },
        tx,
        name ? encryptText(dek, name, conversationId) : EMPTY_BODY,
      );
      lastSeq = row.seq;
      views.push(toMessageView(row, dek));
    }
    return views;
  });
  for (const message of messages)
    await publishToUsers(memberIds, {
      type: "message.created",
      conversationId,
      message,
    });
}

async function announceMemberChanges(
  conversationId: string,
  memberIds: string[],
  added: string[],
  removed: string[],
) {
  if (added.length)
    await publishToUsers(added, {
      type: "conversation.created",
      conversationId,
    });
  for (const userId of removed)
    await publishToUsers([...memberIds, userId], {
      type: "member.left",
      conversationId,
      userId,
    });
  await publishToUsers(memberIds, {
    type: "conversation.updated",
    conversationId,
    patch: { memberCount: memberIds.length },
  });
}

/** The rides of this chapter whose chat this person is in. */
export const listRideChatsOf = (userId: string, chapterId: string) =>
  findRideIdsOfMemberChats(userId, chapterId);

/** The ride's chat, when this person is in it. */
export async function getRideConversationId(rideId: string, userId: string) {
  const conversation = await findConversationByRideId(rideId);
  if (!conversation) return null;
  return (await findConversationMember(conversation.id, userId))
    ? conversation.id
    : null;
}

export async function listConversations(
  userId: string,
  opts: { take?: number; before?: string } = {},
): Promise<ConversationSummary[]> {
  const memberships = await findMembershipsOfUser(userId, {
    take: opts.take ?? CONVERSATION_PAGE_SIZE,
    before: opts.before ? new Date(opts.before) : undefined,
  });
  return toSummaries(memberships);
}

export async function syncConversations(
  userId: string,
  since: string,
): Promise<ConversationSummary[]> {
  const memberships = await findMembershipsChangedSince(
    userId,
    new Date(since),
    CONVERSATION_PAGE_SIZE,
  );
  return toSummaries(memberships);
}

export async function getConversation(
  conversationId: string,
  userId: string,
): Promise<ConversationSummary | null> {
  const membership = await findMembershipOfUser(conversationId, userId);
  if (!membership) return null;
  const [summary] = await toSummaries([membership]);
  return summary ?? null;
}

export const isMember = async (conversationId: string, userId: string) =>
  (await findConversationMember(conversationId, userId)) !== null;

export const listMembers = async (
  conversationId: string,
): Promise<MemberView[]> =>
  (await findMembersOfConversation(conversationId)).map(toMemberView);

export const listMemberUserIds = (conversationId: string) =>
  findMemberUserIds(conversationId);

export const listContactUserIds = (userId: string) =>
  findContactUserIds(userId, CONTACT_LIMIT);

export async function listMessages(
  conversationId: string,
  userId: string,
  opts: { beforeSeq?: number; afterSeq?: number; take?: number } = {},
): Promise<ChatMessageView[]> {
  const conversation = await requireConversation(conversationId);
  await requireMembership(conversationId, userId);

  const rows = await findMessages(conversationId, {
    beforeSeq: opts.beforeSeq,
    afterSeq: opts.afterSeq,
    take: opts.take ?? MESSAGE_PAGE_SIZE,
  });
  const dek = dekOf(conversation);
  return rows.map((row) => toMessageView(row, dek));
}

export async function getMessage(
  messageId: string,
): Promise<ChatMessageView | null> {
  const row = await findMessageById(messageId);
  return row ? toMessageView(row, dekOf(row.conversation)) : null;
}

export async function sendMessage(
  input: SendMessageInput,
): Promise<ChatMessageView> {
  if (input.text.trim().length > MAX_MESSAGE_CHARS)
    throw new DomainError("tooLong");
  const { conversationId, senderId, text, clientId, replyToId } =
    sendMessageInput.parse(input);

  const conversation = await requireConversation(conversationId);
  const membership = await requireMembership(conversationId, senderId);
  if (conversation.frozenAt) throw new DomainError("frozen");
  if (conversation.announcementOnly && membership.role !== "owner")
    throw new DomainError("announcementOnly");

  const dek = dekOf(conversation);
  const seen = await findMessageByClientId(conversationId, senderId, clientId);
  if (seen) return toMessageView(seen, dek);

  const { message, created } = await transaction(async (tx, emit) => {
    await lockConversation(conversationId, tx);
    const locked = await requireConversation(conversationId, tx);

    const already = await findMessageByClientId(
      conversationId,
      senderId,
      clientId,
      tx,
    );
    if (already)
      return { message: toMessageView(already, dek), created: false };

    const reply = replyToId ? await findMessageById(replyToId, tx) : null;
    const seq = locked.lastSeq + 1;
    const row = await insertMessage(
      {
        conversationId,
        seq,
        senderId,
        kind: "text",
        body: encryptText(dek, text, conversationId),
        replyToId:
          reply && reply.conversationId === conversationId ? reply.id : null,
        clientId,
      },
      tx,
    );
    await stampLastMessage(
      conversationId,
      { lastSeq: seq, lastMessageId: row.id, lastMessageAt: row.createdAt },
      tx,
    );
    await emit({
      type: "chat.messageSent",
      conversationId,
      messageId: row.id,
      seq,
      actorUserId: senderId,
      chapterId: locked.chapterId,
    });
    return { message: toMessageView(row, dek), created: true };
  });

  if (created) {
    await publishToUsers(await findMemberUserIds(conversationId), {
      type: "message.created",
      conversationId,
      message,
    });
  }
  return message;
}

export async function editMessage(
  input: EditMessageInput,
): Promise<ChatMessageView> {
  if (input.text.trim().length > MAX_MESSAGE_CHARS)
    throw new DomainError("tooLong");
  const { messageId, userId, text } = editMessageInput.parse(input);

  const row = await findMessageById(messageId);
  if (!row) throw new DomainError("unknownConversation");
  if (row.senderId !== userId) throw new DomainError("notSender");
  if (row.deletedAt !== null) throw new DomainError("editWindowClosed");
  if (Date.now() - row.createdAt.getTime() > EDIT_WINDOW_MS)
    throw new DomainError("editWindowClosed");
  await requireMembership(row.conversationId, userId);

  const dek = dekOf(row.conversation);
  const updated = await stampMessageEdited(
    messageId,
    encryptText(dek, text, row.conversationId),
    new Date(),
  );
  const message = toMessageView(updated, dek);

  await publishToUsers(await findMemberUserIds(row.conversationId), {
    type: "message.updated",
    conversationId: row.conversationId,
    message,
  });
  return message;
}

export async function deleteMessage(
  input: DeleteMessageInput,
): Promise<ChatMessageView> {
  const { messageId, userId } = deleteMessageInput.parse(input);

  const row = await findMessageById(messageId);
  if (!row) throw new DomainError("unknownConversation");
  if (row.senderId !== userId) throw new DomainError("notSender");
  await requireMembership(row.conversationId, userId);

  const updated = await stampMessageDeleted(messageId, EMPTY_BODY, new Date());
  const message = toMessageView(updated, dekOf(row.conversation));

  await publishToUsers(await findMemberUserIds(row.conversationId), {
    type: "message.updated",
    conversationId: row.conversationId,
    message,
  });
  return message;
}

export async function toggleReaction(
  input: ToggleReactionInput,
): Promise<ReactionView[]> {
  const { messageId, userId, emoji } = toggleReactionInput.parse(input);

  const row = await findMessageById(messageId);
  if (!row) throw new DomainError("unknownConversation");
  await requireMembership(row.conversationId, userId);

  if (await findReaction(messageId, userId, emoji))
    await deleteReaction(messageId, userId, emoji);
  else await insertReaction(messageId, userId, emoji);

  const reactions = toReactions(await findReactionsOfMessage(messageId));
  await publishToUsers(await findMemberUserIds(row.conversationId), {
    type: "reaction.changed",
    conversationId: row.conversationId,
    messageId,
    reactions,
  });
  return reactions;
}

export async function markRead(
  input: MarkReadInput,
): Promise<{ lastReadSeq: number }> {
  const { conversationId, userId, seq } = markReadInput.parse(input);
  const conversation = await requireConversation(conversationId);
  const membership = await requireMembership(conversationId, userId);

  const lastReadSeq = Math.min(
    Math.max(membership.lastReadSeq, seq),
    conversation.lastSeq,
  );
  if (lastReadSeq !== membership.lastReadSeq)
    await stampLastRead(conversationId, userId, lastReadSeq, new Date());

  await publish(conversationChannel(conversationId), {
    type: "read",
    conversationId,
    userId,
    seq: lastReadSeq,
  });
  return { lastReadSeq };
}

export async function setTyping({
  conversationId,
  userId,
  typing,
}: {
  conversationId: string;
  userId: string;
  typing: boolean;
}): Promise<void> {
  await requireMembership(conversationId, userId);
  await publish(conversationChannel(conversationId), {
    type: "typing",
    conversationId,
    userId,
    typing,
    until: new Date(Date.now() + TYPING_WINDOW_MS).toISOString(),
  });
}

export async function setMute(input: MuteInput): Promise<void> {
  const { conversationId, userId, until } = muteInput.parse(input);
  await requireMembership(conversationId, userId);
  await stampMutedUntil(
    conversationId,
    userId,
    until === null ? null : new Date(until),
  );
}

/**
 * The last manager of a group someone started by hand hands it on as they
 * leave, so a group is never left without anyone to run it: with nobody in it
 * who may take over, they have to add someone first. Only the very last
 * person leaves without. Whoever leaves a hand-made group is not brought back
 * by a role it follows.
 */
export async function leaveGroup({
  conversationId,
  userId,
  successor,
  eligibleUserIds,
}: {
  conversationId: string;
  userId: string;
  successor?: NamedUser;
  /** Who may take a group over; everyone in it when left out. */
  eligibleUserIds?: string[];
}): Promise<void> {
  const { messages, memberIds, promoted } = await transaction(async (tx) => {
    await lockConversation(conversationId, tx);
    const conversation = await requireConversation(conversationId, tx);
    if (conversation.kind === "direct")
      throw new DomainError("cannotLeaveDirect");
    const membership = await requireMembership(conversationId, userId, tx);
    const dek = dekOf(conversation);
    const views: ChatMessageView[] = [];
    let lastSeq = conversation.lastSeq;

    let promoted: string | null = null;
    if (conversation.origin === "manual" && membership.role === "owner") {
      const others = (
        await findMembersOfConversation(conversationId, tx)
      ).filter((row) => row.userId !== userId);
      const managed = others.some((row) => row.role === "owner");
      const eligible = eligibleUserIds && new Set(eligibleUserIds);
      const heirs = others.filter(
        (row) => !eligible || eligible.has(row.userId),
      );
      if (!managed && others.length) {
        if (!heirs.length) throw new DomainError("noSuccessor");
        const heir = successor
          ? heirs.find((row) => row.userId === successor.userId)
          : undefined;
        if (!heir || !successor) throw new DomainError("lastManager");
        await stampMemberRole(conversationId, [heir.userId], "owner", tx);
        const row = await appendSystemMessage(
          { id: conversationId, lastSeq },
          { type: "madeManager", actorUserId: heir.userId },
          tx,
          nameBody(conversation, successor.name),
        );
        lastSeq = row.seq;
        views.push(toMessageView(row, dek));
        promoted = heir.userId;
      }
    }

    await deleteConversationMember(conversationId, userId, tx);
    if (conversation.origin === "manual")
      await insertOptOut(conversationId, userId, tx);
    const row = await appendSystemMessage(
      { id: conversationId, lastSeq },
      { type: "left", actorUserId: userId },
      tx,
    );
    views.push(toMessageView(row, dek));
    return {
      messages: views,
      memberIds: await findMemberUserIds(conversationId, tx),
      promoted,
    };
  });

  for (const message of messages)
    await publishToUsers(memberIds, {
      type: "message.created",
      conversationId,
      message,
    });
  if (promoted)
    await publishToUsers(memberIds, {
      type: "member.role",
      conversationId,
      userId: promoted,
      role: "owner",
    });
  await publishToUsers([...memberIds, userId], {
    type: "member.left",
    conversationId,
    userId,
  });
  await publishToUsers(memberIds, {
    type: "conversation.updated",
    conversationId,
    patch: { memberCount: memberIds.length },
  });
}

export async function setAnnouncementOnly({
  conversationId,
  userId,
  on,
}: {
  conversationId: string;
  userId: string;
  on: boolean;
}): Promise<void> {
  const change = await transaction(async (tx) => {
    const conversation = await requireOwnedGroup(conversationId, userId, tx);
    if (conversation.announcementOnly === on) return null;

    const memberIds = await findMemberUserIds(conversationId, tx);
    if (!on && memberIds.length > GROUP_ANNOUNCEMENT_THRESHOLD)
      throw new DomainError("aboveThreshold");

    await stampAnnouncementOnly(conversationId, on, tx);
    const row = await appendSystemMessage(
      conversation,
      { type: on ? "announcementOn" : "announcementOff", actorUserId: userId },
      tx,
    );
    return { message: toMessageView(row, dekOf(conversation)), memberIds };
  });
  if (!change) return;

  await publishToUsers(change.memberIds, {
    type: "message.created",
    conversationId,
    message: change.message,
  });
  await publishToUsers(change.memberIds, {
    type: "conversation.updated",
    conversationId,
    patch: { announcementOnly: on },
  });
}

export async function freeze(conversationId: string): Promise<void> {
  const conversation = await requireConversation(conversationId);
  if (conversation.frozenAt) return;

  const frozenAt = new Date();
  await stampFrozenAt(conversationId, frozenAt);
  await publishToUsers(await findMemberUserIds(conversationId), {
    type: "conversation.updated",
    conversationId,
    patch: { frozenAt: frozenAt.toISOString() },
  });
}

/**
 * A ride's chat wraps up with the ride: it stays readable, and anyone in it
 * can pick it up again. A ride without a chat has nothing to freeze.
 */
export async function freezeRideConversation(rideId: string) {
  const conversation = await findConversationByRideId(rideId);
  if (!conversation || conversation.frozenAt) return null;
  await freeze(conversation.id);
  return conversation.id;
}

export const rideIdOf = async (conversationId: string) =>
  (await findConversationById(conversationId))?.rideId ?? null;

export async function continueConversation({
  conversationId,
  userId,
  ownersOnly = false,
}: {
  conversationId: string;
  userId: string;
  ownersOnly?: boolean;
}): Promise<void> {
  const result = await transaction(async (tx) => {
    await lockConversation(conversationId, tx);
    const conversation = await requireConversation(conversationId, tx);
    const membership = await requireMembership(conversationId, userId, tx);
    if (!conversation.frozenAt) return null;
    if (ownersOnly && membership.role !== "owner")
      throw new DomainError("notOwner");

    await stampFrozenAt(conversationId, null, tx);
    const row = await appendSystemMessage(
      conversation,
      { type: "continued", actorUserId: userId },
      tx,
    );
    return {
      message: toMessageView(row, dekOf(conversation)),
      memberIds: await findMemberUserIds(conversationId, tx),
    };
  });
  if (!result) return;

  await publishToUsers(result.memberIds, {
    type: "message.created",
    conversationId,
    message: result.message,
  });
  await publishToUsers(result.memberIds, {
    type: "conversation.updated",
    conversationId,
    patch: { frozenAt: null },
  });
}

export const countUnreadConversations = (userId: string) =>
  countUnreadMemberships(userId, new Date());

export async function listConversationsInScope({
  chapterIds,
  take,
  before,
}: {
  chapterIds: string[] | "all";
  take?: number;
  before?: string;
}): Promise<Omit<ConversationSummary, "me">[]> {
  const conversations = await findConversationsInScope({
    chapterIds: chapterIds === "all" ? null : chapterIds,
    take: take ?? CONVERSATION_PAGE_SIZE,
    before: before ? new Date(before) : undefined,
  });
  const lastMessages = await loadLastMessages(conversations);
  return conversations.map((conversation) =>
    toScopedSummary(
      conversation,
      null,
      lastMessages.get(conversation.id) ?? null,
    ),
  );
}

export async function readConversationAsAdmin(
  conversationId: string,
  opts: { beforeSeq?: number; take?: number } = {},
): Promise<{
  conversation: Omit<ConversationSummary, "me">;
  members: MemberView[];
  messages: ChatMessageView[];
} | null> {
  const conversation = await findConversationWithCounts(conversationId);
  if (!conversation) return null;

  const dek = dekOf(conversation);
  const [lastMessages, members, rows] = await Promise.all([
    loadLastMessages([conversation]),
    findMembersOfConversation(conversationId),
    findMessages(conversationId, {
      beforeSeq: opts.beforeSeq,
      take: opts.take ?? MESSAGE_PAGE_SIZE,
    }),
  ]);

  return {
    conversation: toScopedSummary(
      conversation,
      null,
      lastMessages.get(conversation.id) ?? null,
    ),
    members: members.slice(0, MEMBER_VIEW_LIMIT).map(toMemberView),
    messages: rows.map((row) => toMessageView(row, dek)),
  };
}

export const pruneOldMessages = (olderThan: string, batch = PRUNE_BATCH) =>
  deleteMessagesOlderThan(new Date(olderThan), batch);

export const purgeEmptyConversations = async () =>
  (await deleteEmptyConversations()).count;

export type NamedUser = { userId: string; name: string };

/**
 * A group someone started by hand, which its managers may reshape. Ride chats
 * follow their ride and direct chats have no managers, so neither qualifies.
 */
async function requireOwnedGroup(
  conversationId: string,
  userId: string,
  tx: Prisma.TransactionClient,
) {
  await lockConversation(conversationId, tx);
  const conversation = await requireConversation(conversationId, tx);
  const membership = await requireMembership(conversationId, userId, tx);
  if (
    conversation.kind !== "group" ||
    conversation.origin !== "manual" ||
    membership.role !== "owner"
  )
    throw new DomainError("notOwner");
  return conversation;
}

async function publishSystemLine(
  conversationId: string,
  message: ChatMessageView,
  patch: ConversationPatch,
) {
  const memberIds = await findMemberUserIds(conversationId);
  await publishToUsers(memberIds, {
    type: "message.created",
    conversationId,
    message,
  });
  await publishToUsers(memberIds, {
    type: "conversation.updated",
    conversationId,
    patch,
  });
}

export async function renameGroup({
  conversationId,
  userId,
  title,
}: {
  conversationId: string;
  userId: string;
  title: string;
}): Promise<{ title: string }> {
  const next = groupTitle.parse(title);
  const message = await transaction(async (tx) => {
    const conversation = await requireOwnedGroup(conversationId, userId, tx);
    if (conversation.title === next) return null;
    await stampTitle(conversationId, next, tx);
    const row = await appendSystemMessage(
      conversation,
      { type: "renamed", actorUserId: userId },
      tx,
    );
    return toMessageView(row, dekOf(conversation));
  });
  if (message)
    await publishSystemLine(conversationId, message, { title: next });
  return { title: next };
}

/**
 * A manager adding someone overrides an earlier opt-out. In a role group,
 * whoever holds its role joins as one the role brought, and leaves with it;
 * anyone else added by hand stays until they leave or are removed.
 */
export async function addMembers({
  conversationId,
  userId,
  members,
}: {
  conversationId: string;
  userId: string;
  members: (NamedUser & { roles: ChapterRole[] })[];
}): Promise<{ added: string[] }> {
  const change = await transaction(async (tx) => {
    const conversation = await requireOwnedGroup(conversationId, userId, tx);
    const have = new Set(await findMemberUserIds(conversationId, tx));
    const added = [...new Set(members.map((member) => member.userId))].filter(
      (memberId) => !have.has(memberId),
    );
    if (have.size + added.length > GROUP_MAX_TOTAL)
      throw new DomainError("tooManyMembers");
    if (!added.length) return null;
    const followed = chapterRole.safeParse(conversation.followsRole).data;
    const rolesOf = new Map(
      members.map((member) => [member.userId, member.roles]),
    );
    await insertConversationMembers(
      conversationId,
      added.map((memberId) => ({
        userId: memberId,
        role: "member" as const,
        viaRole:
          followed !== undefined &&
          (rolesOf.get(memberId) ?? []).includes(followed),
      })),
      tx,
    );
    await deleteOptOuts(conversationId, added, tx);
    const announcing =
      !conversation.announcementOnly &&
      have.size + added.length > GROUP_ANNOUNCEMENT_THRESHOLD;
    if (announcing) await stampAnnouncementOnly(conversationId, true, tx);
    return { added, announcing };
  });
  if (!change) return { added: [] };

  await followMemberChanges(
    conversationId,
    new Map(members.map((member) => [member.userId, member.name])),
    change.added,
    [],
    change.announcing,
  );
  return { added: change.added };
}

/** Someone a manager removes is not brought back by the role the group follows. */
export async function removeMember({
  conversationId,
  userId,
  member,
}: {
  conversationId: string;
  userId: string;
  member: NamedUser;
}): Promise<void> {
  if (member.userId === userId) throw new DomainError("self");
  const removed = await transaction(async (tx) => {
    await requireOwnedGroup(conversationId, userId, tx);
    const target = await findConversationMember(
      conversationId,
      member.userId,
      tx,
    );
    if (!target) return false;
    await deleteConversationMember(conversationId, member.userId, tx);
    await insertOptOut(conversationId, member.userId, tx);
    return true;
  });
  if (!removed) return;

  await followMemberChanges(
    conversationId,
    new Map([[member.userId, member.name]]),
    [],
    [member.userId],
    false,
  );
}

/**
 * Ties a group to a role, unties it, or fills it up again. It is a manager's
 * deliberate choice, so it brings in every holder of the role, also those who
 * left or were removed before; only the automatic sync honours an opt-out.
 * Untying keeps everyone and makes them all hand-picked. Switching the role
 * lets go of those the old role brought. Choosing the role the group already
 * follows brings back whoever of its holders is missing.
 * `holderUserIds` is the role's roster in the chapter, read by the caller.
 */
export async function setFollowsRole({
  conversationId,
  userId,
  role,
  holderUserIds,
  namesOf,
}: {
  conversationId: string;
  userId: string;
  role: ChapterRole | null;
  holderUserIds: string[];
  namesOf: (userIds: string[]) => Promise<Map<string, string>>;
}): Promise<{ added: number }> {
  const change = await transaction(async (tx) => {
    const conversation = await requireOwnedGroup(conversationId, userId, tx);
    const retied = conversation.followsRole !== role;
    if (!retied && role === null) return null;
    const current = await findMembersOfConversation(conversationId, tx);

    let added: string[] = [];
    let removed: string[] = [];
    if (role === null) {
      await stampViaRole(conversationId, "all", false, tx);
    } else {
      const have = new Set(current.map((member) => member.userId));
      const holding = new Set(holderUserIds);
      removed = retied
        ? current
            .filter(
              (member) =>
                member.viaRole &&
                member.role !== "owner" &&
                !holding.has(member.userId),
            )
            .map((member) => member.userId)
        : [];
      added = [...holding].filter((holderId) => !have.has(holderId));
      const nowByRole = current
        .filter((member) => holding.has(member.userId) && !member.viaRole)
        .map((member) => member.userId);
      if (nowByRole.length)
        await stampViaRole(conversationId, nowByRole, true, tx);
      const size = current.length - removed.length + added.length;
      if (size > GROUP_MAX_TOTAL) throw new DomainError("tooManyMembers");
      if (removed.length)
        await deleteConversationMembers(conversationId, removed, tx);
      if (added.length) {
        await insertConversationMembers(
          conversationId,
          added.map((holderId) => ({
            userId: holderId,
            role: "member" as const,
            viaRole: true,
          })),
          tx,
        );
        await deleteOptOuts(conversationId, added, tx);
      }
    }
    if (!retied && !added.length) return null;

    let message: ChatMessageView | null = null;
    if (retied) {
      await stampFollowsRole(conversationId, role, tx);
      const row = await appendSystemMessage(
        conversation,
        { type: "roleChanged", actorUserId: userId },
        tx,
      );
      message = toMessageView(row, dekOf(conversation));
    }
    const size = current.length - removed.length + added.length;
    const announcing =
      !conversation.announcementOnly && size > GROUP_ANNOUNCEMENT_THRESHOLD;
    if (announcing) await stampAnnouncementOnly(conversationId, true, tx);
    return { message, added, removed, announcing };
  });
  if (!change) return { added: 0 };

  if (change.message)
    await publishSystemLine(conversationId, change.message, {
      followsRole: role,
    });
  if (change.added.length || change.removed.length || change.announcing)
    await followMemberChanges(
      conversationId,
      await namesOf([...change.added, ...change.removed]),
      change.added,
      change.removed,
      change.announcing,
    );
  return { added: change.added.length };
}

/**
 * Up to GROUP_MAX_MANAGERS people manage a group someone started by hand, all
 * with the same rights; at least one always does.
 */
export async function setManager({
  conversationId,
  userId,
  member,
  manager,
}: {
  conversationId: string;
  userId: string;
  member: NamedUser;
  manager: boolean;
}): Promise<void> {
  const message = await transaction(async (tx) => {
    const conversation = await requireOwnedGroup(conversationId, userId, tx);
    const target = await findConversationMember(
      conversationId,
      member.userId,
      tx,
    );
    if (!target) throw new DomainError("notMember");
    if ((target.role === "owner") === manager) return null;

    const managers = (
      await findMembersOfConversation(conversationId, tx)
    ).filter((row) => row.role === "owner").length;
    if (manager && managers >= GROUP_MAX_MANAGERS)
      throw new DomainError("tooManyManagers");
    if (!manager && managers <= 1) throw new DomainError("lastManager");

    await stampMemberRole(
      conversationId,
      [member.userId],
      manager ? "owner" : "member",
      tx,
    );
    const row = await appendSystemMessage(
      conversation,
      {
        type: manager ? "madeManager" : "unmadeManager",
        actorUserId: member.userId,
      },
      tx,
      nameBody(conversation, member.name),
    );
    return toMessageView(row, dekOf(conversation));
  });
  if (!message) return;

  const memberIds = await findMemberUserIds(conversationId);
  await publishToUsers(memberIds, {
    type: "message.created",
    conversationId,
    message,
  });
  await publishToUsers(memberIds, {
    type: "member.role",
    conversationId,
    userId: member.userId,
    role: manager ? "owner" : "member",
  });
}

const nameBody = (
  conversation: { id: string; dek: Uint8Array; keyVersion: number },
  name: string,
) =>
  name ? encryptText(dekOf(conversation), name, conversation.id) : EMPTY_BODY;

async function followMemberChanges(
  conversationId: string,
  names: Map<string, string>,
  added: string[],
  removed: string[],
  announcing: boolean,
) {
  const memberIds = await findMemberUserIds(conversationId);
  if (added.length || removed.length)
    await announceMemberChanges(conversationId, memberIds, added, removed);
  if (announcing)
    await publishToUsers(memberIds, {
      type: "conversation.updated",
      conversationId,
      patch: { announcementOnly: true },
    });
  if (added.length || removed.length)
    await markComingsAndGoings(
      conversationId,
      memberIds,
      names,
      added,
      removed,
    );
}

/** The hand-made groups this person manages, with the chapter of each. */
export const listGroupsManagedBy = async (userId: string) =>
  (await findManagedGroups(userId)).map((row) => ({
    conversationId: row.conversationId,
    chapterId: row.conversation.chapterId,
  }));

type ConversationRecord = Awaited<ReturnType<typeof requireConversation>>;

async function changeManager(
  conversationId: string,
  member: NamedUser,
  manager: boolean,
  guard: (conversation: ConversationRecord, managers: number) => void,
  tx: Prisma.TransactionClient,
) {
  await lockConversation(conversationId, tx);
  const conversation = await requireConversation(conversationId, tx);
  const rows = await findMembersOfConversation(conversationId, tx);
  const target = rows.find((row) => row.userId === member.userId);
  if (!target) throw new DomainError("notMember");
  guard(conversation, rows.filter((row) => row.role === "owner").length);
  if ((target.role === "owner") === manager) return null;

  await stampMemberRole(
    conversationId,
    [member.userId],
    manager ? "owner" : "member",
    tx,
  );
  const row = await appendSystemMessage(
    conversation,
    {
      type: manager ? "madeManager" : "unmadeManager",
      actorUserId: member.userId,
    },
    tx,
    nameBody(conversation, member.name),
  );
  return toMessageView(row, dekOf(conversation));
}

async function publishManagerChange(
  conversationId: string,
  message: ChatMessageView,
  userId: string,
  manager: boolean,
) {
  const memberIds = await findMemberUserIds(conversationId);
  await publishToUsers(memberIds, {
    type: "message.created",
    conversationId,
    message,
  });
  await publishToUsers(memberIds, {
    type: "member.role",
    conversationId,
    userId,
    role: manager ? "owner" : "member",
  });
}

/**
 * Someone who may no longer run groups (only a passenger now, out of the
 * chapter, no longer an admin) stops managing this one. The group may be left
 * without a manager; nobody is put in charge without someone deciding so.
 */
export async function stepDown(
  conversationId: string,
  member: NamedUser,
): Promise<boolean> {
  const message = await transaction((tx) =>
    changeManager(conversationId, member, false, () => {}, tx),
  );
  if (!message) return false;
  await publishManagerChange(conversationId, message, member.userId, false);
  return true;
}

/**
 * An admin of the group's chapter who is in a group nobody manages takes it
 * over. The caller has checked they administer it.
 */
export async function takeOver(
  conversationId: string,
  member: NamedUser,
): Promise<void> {
  const message = await transaction((tx) =>
    changeManager(
      conversationId,
      member,
      true,
      (conversation, managers) => {
        if (conversation.kind !== "group" || conversation.origin !== "manual")
          throw new DomainError("notOwner");
        if (managers > 0) throw new DomainError("stillManaged");
      },
      tx,
    ),
  );
  if (message)
    await publishManagerChange(conversationId, message, member.userId, true);
}
