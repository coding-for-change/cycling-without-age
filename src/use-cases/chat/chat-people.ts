import { chat } from "@/features/chat";
import type { ChatMessageView } from "@/features/chat";
import { profile } from "@/features/profile";
import { avatarSeed, avatarSvg } from "@/lib/avatar";
import type { Viewer } from "../person-access";
import { visiblePhotoUrls } from "./chat-inbox";

export const CHAT_PEOPLE_LIMIT = 100;

export type ChatPerson = {
  userId: string;
  name: string;
  avatarSvg: string;
  photoUrl: string | null;
};

export const peopleInMessages = (messages: ChatMessageView[]) => [
  ...new Set(
    messages.flatMap((message) =>
      [message.senderId, message.replyTo?.senderId ?? null].filter(
        (userId): userId is string => userId !== null,
      ),
    ),
  ),
];

export async function chatPeople(
  viewer: Viewer,
  userIds: string[],
): Promise<ChatPerson[]> {
  if (userIds.length === 0) return [];
  const [profiles, photos] = await Promise.all([
    profile.getProfiles(userIds),
    visiblePhotoUrls(viewer, userIds),
  ]);
  return profiles.map((person) => ({
    userId: person.id,
    name: person.name,
    avatarSvg: avatarSvg(avatarSeed(person.email)),
    photoUrl: photos.get(person.id) ?? null,
  }));
}

export async function resolveChatPeople(
  conversationId: string,
  viewer: Viewer,
  userIds: string[],
): Promise<ChatPerson[] | null> {
  if (!(await chat.isMember(conversationId, viewer.user.id))) return null;
  const known = await chat.knownPeopleAmong(
    conversationId,
    userIds.slice(0, CHAT_PEOPLE_LIMIT),
  );
  return chatPeople(viewer, known);
}
