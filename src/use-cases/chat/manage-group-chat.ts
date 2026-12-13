import { chat } from "@/features/chat";
import { membership } from "@/features/membership";
import { profile } from "@/features/profile";
import { parseRoles } from "@/lib/access";
import type { Access, ChapterRole } from "@/lib/access";
import { DomainError } from "@/lib/domain-error";
import { administersAny, chaptersOfGroup, mayRunGroups } from "./group-scope";

type Viewer = { viewerUserId: string; viewerAccess: Access };

const namesOf = async (userIds: string[]) =>
  new Map(
    (userIds.length ? await profile.getProfiles(userIds) : []).map((person) => [
      person.id,
      person.name,
    ]),
  );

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

  const runs = await mayRunGroups(chapterIds, [viewer.viewerUserId]);
  if (!runs.has(viewer.viewerUserId)) throw new DomainError("notOwner");

  return { chapterIds };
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
  const { chapterIds } = await ownGroup(conversationId, viewer);
  const roster = await membership.listMembersOfChapters(chapterIds);
  const rolesOf = new Map(roster.map((m) => [m.userId, parseRoles(m.role)]));
  const wanted = [...new Set(memberUserIds)].filter(
    (userId) => userId !== viewer.viewerUserId,
  );
  if (wanted.some((userId) => !rolesOf.has(userId)))
    throw new DomainError("notReachable");

  const names = await namesOf(wanted);
  return chat.addMembers({
    conversationId,
    userId: viewer.viewerUserId,
    members: wanted.map((userId) => ({
      userId,
      name: names.get(userId) ?? "",
      roles: rolesOf.get(userId) ?? [],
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

/**
 * Tying a group to a role, or filling it up again, is an admin's call, as
 * when it is created; untying it is any manager's, so one who has since lost
 * the admin role can still freeze the group as it is.
 */
export async function setGroupRole({
  conversationId,
  role,
  ...viewer
}: Viewer & {
  conversationId: string;
  role: ChapterRole | null;
}): Promise<{ added: number }> {
  const { chapterIds } = await ownGroup(conversationId, viewer);
  const [admin, roster] = await Promise.all([
    administersAny(viewer.viewerAccess, chapterIds),
    membership.listMembersOfChapters(chapterIds),
  ]);
  if (role !== null && !admin) throw new DomainError("notChapterMember");

  const holderUserIds =
    role === null
      ? []
      : roster
          .filter((m) => parseRoles(m.role).includes(role))
          .map((m) => m.userId);

  return chat.setFollowsRole({
    conversationId,
    userId: viewer.viewerUserId,
    role,
    holderUserIds,
    namesOf,
  });
}

export async function setGroupManager({
  conversationId,
  memberUserId,
  manager,
  ...viewer
}: Viewer & {
  conversationId: string;
  memberUserId: string;
  manager: boolean;
}): Promise<void> {
  const { chapterIds } = await ownGroup(conversationId, viewer);
  if (
    manager &&
    !(await mayRunGroups(chapterIds, [memberUserId])).has(memberUserId)
  )
    throw new DomainError("notEligible");
  const name = (await namesOf([memberUserId])).get(memberUserId) ?? "";
  await chat.setManager({
    conversationId,
    userId: viewer.viewerUserId,
    member: { userId: memberUserId, name },
    manager,
  });
}

export async function leaveGroupChat({
  viewerUserId,
  conversationId,
  successorUserId,
}: {
  viewerUserId: string;
  conversationId: string;
  successorUserId?: string;
}): Promise<void> {
  const conversation = await chat.getConversation(conversationId, viewerUserId);
  if (!conversation) throw new DomainError("notMember");
  const eligibleUserIds = [
    ...(await mayRunGroups(
      chaptersOfGroup(conversation),
      await chat.listMemberUserIds(conversationId),
    )),
  ];
  const successor = successorUserId
    ? {
        userId: successorUserId,
        name: (await namesOf([successorUserId])).get(successorUserId) ?? "",
      }
    : undefined;
  await chat.leaveGroup({
    conversationId,
    userId: viewerUserId,
    successor,
    eligibleUserIds,
  });
}

export async function takeOverGroupChat({
  conversationId,
  ...viewer
}: Viewer & { conversationId: string }): Promise<void> {
  const conversation = await chat.getConversation(
    conversationId,
    viewer.viewerUserId,
  );
  if (!conversation) throw new DomainError("notMember");
  const chapterIds = chaptersOfGroup(conversation);
  if (
    conversation.kind !== "group" ||
    conversation.origin !== "manual" ||
    !(await administersAny(viewer.viewerAccess, chapterIds))
  )
    throw new DomainError("notChapterMember");

  const name =
    (await namesOf([viewer.viewerUserId])).get(viewer.viewerUserId) ?? "";
  await chat.takeOver(conversationId, {
    userId: viewer.viewerUserId,
    name,
  });
}
