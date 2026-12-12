import { chat } from "@/features/chat";
import { membership } from "@/features/membership";
import { profile } from "@/features/profile";
import { parseRoles, runsChatGroups } from "@/lib/access";
import type { Access } from "@/lib/access";
import { DomainError } from "@/lib/domain-error";
import { administersAny, chaptersOfGroup } from "./group-scope";

type Viewer = { viewerUserId: string; viewerAccess: Access };

const namesOf = async (userIds: string[]) =>
  new Map(
    (userIds.length ? await profile.getProfiles(userIds) : []).map((person) => [
      person.id,
      person.name,
    ]),
  );

/**
 * The owner of a group someone started by hand, who is still a pilot or an
 * admin of its chapter, or administers it from above. An owner who has left
 * the chapter, or is only a passenger there now, keeps reading but no longer
 * reshapes the group.
 */
async function ownGroup(conversationId: string, viewer: Viewer) {
  const conversation = await chat.getConversation(
    conversationId,
    viewer.viewerUserId,
  );
  if (!conversation) throw new DomainError("notMember");
  const chapterIds = chaptersOfGroup(conversation);
  if (
    conversation.kind !== "group" ||
    conversation.origin !== "manual" ||
    conversation.me.role !== "owner" ||
    chapterIds.length === 0
  )
    throw new DomainError("notOwner");

  const [admin, roster] = await Promise.all([
    administersAny(viewer.viewerAccess, chapterIds),
    membership.listMembersOfChapters(chapterIds),
  ]);
  const own = roster.filter((m) => m.userId === viewer.viewerUserId);
  if (!admin && !own.some((m) => runsChatGroups(parseRoles(m.role))))
    throw new DomainError("notOwner");

  return { chapterIds, roster, admin };
}

export async function renameGroupChat({
  conversationId,
  title,
  ...viewer
}: Viewer & { conversationId: string; title: string }) {
  await ownGroup(conversationId, viewer);
  return chat.renameGroup({
    conversationId,
    userId: viewer.viewerUserId,
    title,
  });
}

export async function addGroupMembers({
  conversationId,
  memberUserIds,
  ...viewer
}: Viewer & {
  conversationId: string;
  memberUserIds: string[];
}): Promise<{ added: string[] }> {
  const { roster } = await ownGroup(conversationId, viewer);
  const inChapter = new Set(roster.map((m) => m.userId));
  const wanted = [...new Set(memberUserIds)].filter(
    (userId) => userId !== viewer.viewerUserId,
  );
  if (wanted.some((userId) => !inChapter.has(userId)))
    throw new DomainError("notReachable");

  const names = await namesOf(wanted);
  return chat.addMembers({
    conversationId,
    userId: viewer.viewerUserId,
    members: wanted.map((userId) => ({
      userId,
      name: names.get(userId) ?? "",
    })),
  });
}

export async function setGroupAnnouncement({
  conversationId,
  on,
  ...viewer
}: Viewer & { conversationId: string; on: boolean }): Promise<void> {
  await ownGroup(conversationId, viewer);
  await chat.setAnnouncementOnly({
    conversationId,
    userId: viewer.viewerUserId,
    on,
  });
}

export async function removeGroupMember({
  conversationId,
  memberUserId,
  ...viewer
}: Viewer & {
  conversationId: string;
  memberUserId: string;
}): Promise<void> {
  await ownGroup(conversationId, viewer);
  const name = (await namesOf([memberUserId])).get(memberUserId) ?? "";
  await chat.removeMember({
    conversationId,
    userId: viewer.viewerUserId,
    member: { userId: memberUserId, name },
  });
}
