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
import { chatPeople, peopleInMessages, type ChatPerson } from "./chat-people";
import { administersAny, chaptersOfGroup, mayRunGroups } from "./group-scope";

export const MEMBER_PAGE_SIZE = 200;

export type ConversationMemberView = Omit<MemberView, "mutedUntil"> & {
  name: string;
  avatarSvg: string | null;
  photoUrl: string | null;
  online: boolean;
  canManage: boolean;
};

export type GroupManagement = {
  managed: boolean;
  mayTakeOver: boolean;
};

export type GroupSuccessor = { userId: string; name: string };

export type ConversationView = {
  conversation: ConversationSummary;
  display: ChatDisplay;
  members: ConversationMemberView[];
  memberIds: string[];
  successors: GroupSuccessor[];
  people: ChatPerson[];
  reads: Record<string, number>;
  messages: ChatMessageView[];
  event: { cancelled: boolean } | null;
  management: GroupManagement | null;
  viewerId: string;
};

type People = Map<
  string,
  Awaited<ReturnType<typeof profile.getProfiles>>[number]
>;

async function arrangeMembers(
  conversation: ConversationSummary,
  members: MemberView[],
) {
  const handMade =
    conversation.kind === "group" && conversation.origin === "manual";
  const chapterIds = handMade ? chaptersOfGroup(conversation) : [];
  const manages = handMade && conversation.me.role === "owner";
  const memberIds = members.map((member) => member.userId);
  const [profiles, eligible] = await Promise.all([
    profile.getProfiles(memberIds),
    manages ? mayRunGroups(chapterIds, memberIds) : null,
  ]);
  const people: People = new Map(profiles.map((person) => [person.id, person]));
  const nameOf = (member: MemberView) => people.get(member.userId)?.name ?? "";
  const rankOf = (member: MemberView) =>
    member.role === "owner" ? 0 : eligible?.has(member.userId) ? 1 : 2;
  const ordered = [...members].sort(
    (a, b) => rankOf(a) - rankOf(b) || nameOf(a).localeCompare(nameOf(b)),
  );
  return { ordered, people, eligible, manages, handMade, chapterIds };
}

async function viewsOf(
  viewer: Viewer,
  page: MemberView[],
  people: People,
  mayRun: Set<string>,
) {
  const ids = page.map((member) => member.userId);
  const [photos, online] = await Promise.all([
    visiblePhotoUrls(viewer, ids),
    presence.isOnline(ids),
  ]);
  const views: ConversationMemberView[] = page.map((member) => {
    const person = people.get(member.userId);
    return {
      userId: member.userId,
      role: member.role,
      lastReadSeq: member.lastReadSeq,
      joinedAt: member.joinedAt,
      viaRole: member.viaRole,
      name: person?.name ?? "",
      avatarSvg: person ? avatarSvg(avatarSeed(person.email)) : null,
      photoUrl: person ? (photos.get(member.userId) ?? null) : null,
      online: online.has(member.userId),
      canManage: mayRun.has(member.userId),
    };
  });
  return { views, photos };
}

async function pageOf(
  viewer: Viewer,
  arranged: Awaited<ReturnType<typeof arrangeMembers>>,
  offset: number,
) {
  const page = arranged.ordered.slice(offset, offset + MEMBER_PAGE_SIZE);
  const mayRun =
    arranged.eligible ??
    (await mayRunGroups(
      arranged.chapterIds,
      page.map((member) => member.userId),
    ));
  return viewsOf(viewer, page, arranged.people, mayRun);
}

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

  const memberIds = members.map((member) => member.userId);
  const managed = members.some((member) => member.role === "owner");
  const [arranged, administers] = await Promise.all([
    arrangeMembers(conversation, members),
    conversation.kind === "group" &&
    conversation.origin === "manual" &&
    !managed
      ? administersAny(viewer.access, chaptersOfGroup(conversation))
      : Promise.resolve(false),
  ]);
  const { manages, handMade, eligible } = arranged;
  const names = arranged.people;
  const { views, photos } = await pageOf(viewer, arranged, 0);
  const shownIds = new Set(views.map((member) => member.userId));
  const people = await chatPeople(
    viewer,
    await chat.knownPeopleAmong(
      conversationId,
      peopleInMessages(messages).filter((id) => !shownIds.has(id)),
    ),
  );
  const heirIds =
    manages && eligible
      ? arranged.ordered
          .map((member) => member.userId)
          .filter((memberId) => memberId !== userId && eligible.has(memberId))
      : [];

  return {
    conversation,
    display: displayOf(conversation, names, photos),
    members: views,
    memberIds: manages ? memberIds : [],
    successors: heirIds.map((heirId) => ({
      userId: heirId,
      name: names.get(heirId)?.name ?? "",
    })),
    people,
    reads: Object.fromEntries(
      members.map((member) => [member.userId, member.lastReadSeq]),
    ),
    messages,
    event,
    management: handMade
      ? { managed, mayTakeOver: !managed && administers }
      : null,
    viewerId: userId,
  };
}

export async function listMoreMembers(
  conversationId: string,
  viewer: Viewer,
  offset: number,
): Promise<{ members: ConversationMemberView[]; total: number } | null> {
  const conversation = await chat.getConversation(
    conversationId,
    viewer.user.id,
  );
  if (!conversation || conversation.kind !== "group") return null;

  const members = await chat.listMembers(conversationId);
  const arranged = await arrangeMembers(conversation, members);
  const { views } = await pageOf(viewer, arranged, offset);
  return { members: views, total: arranged.ordered.length };
}
