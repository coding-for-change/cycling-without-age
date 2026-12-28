import { z } from "zod";
import { chapterRole } from "@/lib/access";
import type { ChapterRole } from "@/lib/access";

export const MAX_MESSAGE_CHARS = 4000;

// Above 100 members a group turns into an announcement channel by itself, and
// its managers cannot switch that off again until it shrinks.
export const GROUP_ANNOUNCEMENT_THRESHOLD = 100;

export const GROUP_MAX_MEMBERS = 1000;
export const GROUP_MAX_MANAGERS = 5;
export const GROUP_TITLE_MAX = 120;
export const MUTE_PRESETS = ["8h", "1w", "forever"] as const;
export type MutePreset = (typeof MUTE_PRESETS)[number];
export const GROUP_MIN_OTHER_MEMBERS = 1;
export const CONVERSATION_PAGE_SIZE = 50;
export const MESSAGE_PAGE_SIZE = 50;
export const EDIT_WINDOW_MS = 15 * 60_000;
export const MUTE_FOREVER = "9999-12-31T00:00:00.000Z";

export const conversationKind = z.enum(["direct", "group"]);
export type ConversationKind = z.infer<typeof conversationKind>;

export const conversationOrigin = z.enum(["manual", "ride"]);
export type ConversationOrigin = z.infer<typeof conversationOrigin>;

export const conversationMemberRole = z.enum(["owner", "member"]);
export type ConversationMemberRole = z.infer<typeof conversationMemberRole>;

export const chatMessageKind = z.enum(["text", "system"]);
export type ChatMessageKind = z.infer<typeof chatMessageKind>;

export const systemMeta = z.object({
  type: z.enum([
    "left",
    "continued",
    "announcementOn",
    "announcementOff",
    "joined",
    "departed",
    "renamed",
    "roleChanged",
    "madeManager",
    "unmadeManager",
  ]),
  actorUserId: z.string().nullable(),
});
export type SystemMeta = z.infer<typeof systemMeta>;

export type ReactionView = { emoji: string; userIds: string[] };

export type ChatMessageView = {
  id: string;
  conversationId: string;
  seq: number;
  senderId: string | null;
  kind: ChatMessageKind;
  text: string;
  /** Holds a flagged word, so others see it folded away at first. */
  flagged: boolean;
  meta: SystemMeta | null;
  replyTo: {
    id: string;
    senderId: string | null;
    text: string;
    flagged: boolean;
  } | null;
  clientId: string | null;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  reactions: ReactionView[];
};

export type ConversationSummary = {
  id: string;
  kind: ConversationKind;
  origin: ConversationOrigin;
  title: string | null;
  chapterId: string | null;
  announcementOnly: boolean;
  frozenAt: string | null;
  lastSeq: number;
  lastMessageAt: string | null;
  otherUserId: string | null;
  memberCount: number;
  followsRole: ChapterRole | null;
  lastMessage: ChatMessageView | null;
  me: {
    role: ConversationMemberRole;
    lastReadSeq: number;
    mutedUntil: string | null;
  };
};

export type MemberView = {
  userId: string;
  role: ConversationMemberRole;
  lastReadSeq: number;
  joinedAt: string;
  viaRole: boolean;
  mutedUntil: string | null;
};

const id = z.string().min(1).max(64);
const isoString = z.iso.datetime();

export const sendMessageInput = z.object({
  conversationId: id,
  senderId: id,
  text: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
  clientId: z.string().min(1).max(64),
  replyToId: id.optional(),
});
export type SendMessageInput = z.infer<typeof sendMessageInput>;

export const editMessageInput = z.object({
  messageId: id,
  userId: id,
  text: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
});
export type EditMessageInput = z.infer<typeof editMessageInput>;

export const deleteMessageInput = z.object({ messageId: id, userId: id });
export type DeleteMessageInput = z.infer<typeof deleteMessageInput>;

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export const isSingleEmoji = (value: string) =>
  [...graphemes.segment(value)].length === 1 &&
  /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u.test(value);

export const emoji = z
  .string()
  .min(1)
  .max(32)
  .refine(isSingleEmoji, "one emoji");

export const groupTitle = z
  .string()
  .transform((value) => value.replace(/\s+/g, " ").trim())
  .pipe(z.string().min(1).max(GROUP_TITLE_MAX));

export const toggleReactionInput = z.object({
  messageId: id,
  userId: id,
  emoji,
});
export type ToggleReactionInput = z.infer<typeof toggleReactionInput>;

export const markReadInput = z.object({
  conversationId: id,
  userId: id,
  seq: z.number().int().min(0),
});
export type MarkReadInput = z.infer<typeof markReadInput>;

export const muteInput = z.object({
  conversationId: id,
  userId: id,
  until: isoString.nullable(),
});
export type MuteInput = z.infer<typeof muteInput>;

export const createGroupInput = z
  .object({
    title: groupTitle,
    chapterId: id,
    createdByUserId: id,
    memberUserIds: z
      .array(id)
      .max(GROUP_MAX_MEMBERS)
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "members must be unique",
      ),
    followsRole: chapterRole.nullable().default(null),
    roleMemberUserIds: z.array(id).max(GROUP_MAX_MEMBERS).default([]),
    announcementOnly: z.boolean().default(false),
  })
  .refine(
    ({ createdByUserId, memberUserIds }) =>
      !memberUserIds.includes(createdByUserId),
    "members must not include the creator",
  )
  .refine(
    ({ followsRole, memberUserIds }) =>
      followsRole !== null || memberUserIds.length >= GROUP_MIN_OTHER_MEMBERS,
    "a hand-picked group needs at least one other member",
  )
  .refine(
    ({ followsRole, createdByUserId, memberUserIds, roleMemberUserIds }) =>
      (followsRole !== null || roleMemberUserIds.length === 0) &&
      roleMemberUserIds.every(
        (userId) =>
          userId === createdByUserId || memberUserIds.includes(userId),
      ),
    "role members must be members of a role group",
  );
export type CreateGroupInput = z.input<typeof createGroupInput>;

export const getOrCreateDirectInput = z
  .object({
    userIds: z.tuple([id, id]),
    chapterId: id.nullable(),
    createdByUserId: id,
  })
  .refine(({ userIds }) => userIds[0] !== userIds[1], "userIds must differ");
export type GetOrCreateDirectInput = z.infer<typeof getOrCreateDirectInput>;
