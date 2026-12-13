import { chat } from "@/features/chat";
import type {
  ChatMessageView,
  ConversationSummary,
  MemberView,
} from "@/features/chat";
import { profile } from "@/features/profile";
import { avatarSeed, avatarSvg } from "@/lib/avatar";
import { presence } from "@/lib/realtime";
import type { Viewer } from "../person-access";
import { eventOfChat } from "../ride-chat";
import { displayOf, visiblePhotoUrls, type ChatDisplay } from "./chat-inbox";
import { administersAny, chaptersOfGroup, mayRunGroups } from "./group-scope";

const MEMBER_DISPLAY_LIMIT = 200;

export type ConversationMemberView = Omit<MemberView, "mutedUntil"> & {
  name: string;
  avatarSvg: string | null;
  photoUrl: string | null;
  online: boolean;
  /** May run the group: a pilot or admin of its chapter, or an admin above. */
  canManage: boolean;
};

export type GroupManagement = {
  /** Someone manages the group. */
  managed: boolean;
  /** The viewer administers its chapter and may take it over while nobody manages it. */
  mayTakeOver: boolean;
};

export type ConversationView = {
  conversation: ConversationSummary;
  display: ChatDisplay;
  members: ConversationMemberView[];
  messages: ChatMessageView[];
  event: { cancelled: boolean } | null;
  management: GroupManagement | null;
  viewerId: string;
};

export async function getConversationView(
  conversationId: string,
  viewer: Viewer,
): Promise<ConversationView | null> {
  const userId = viewer.user.id;
  const conversation = await chat.getConversation(conversationId, userId);
  if (!conversation) return null;

  const [members, messages, event] = await Promise.all([
    chat.listMembers(conversationId),
    chat.listMessages(conversationId, userId),
    conversation.origin === "ride" ? eventOfChat(conversationId) : null,
  ]);

  const shown = members.slice(0, MEMBER_DISPLAY_LIMIT);
  const ids = shown.map((member) => member.userId);
  const handMade =
    conversation.kind === "group" && conversation.origin === "manual";
  const chapterIds = handMade ? chaptersOfGroup(conversation) : [];
  const managed = members.some((member) => member.role === "owner");
  const [profiles, photos, online, mayRun, administers] = await Promise.all([
    profile.getProfiles(ids),
    visiblePhotoUrls(viewer, ids),
    presence.isOnline(ids),
    mayRunGroups(chapterIds, ids),
    handMade && !managed
      ? administersAny(viewer.access, chapterIds)
      : Promise.resolve(false),
  ]);
  const people = new Map(profiles.map((person) => [person.id, person]));

  return {
    conversation,
    display: displayOf(conversation, people, photos),
    members: shown.map((member) => {
      const person = people.get(member.userId);
      return {
        userId: member.userId,
        role: member.role,
        lastReadSeq: member.lastReadSeq,
        joinedAt: member.joinedAt,
        name: person?.name ?? "",
        avatarSvg: person ? avatarSvg(avatarSeed(person.email)) : null,
        photoUrl: person ? (photos.get(member.userId) ?? null) : null,
        online: online.has(member.userId),
        canManage: mayRun.has(member.userId),
      };
    }),
    messages,
    event,
    management: handMade
      ? { managed, mayTakeOver: !managed && administers }
      : null,
    viewerId: userId,
  };
}
