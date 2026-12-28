import { blocks } from "@/features/blocks";
import { chapters } from "@/features/chapters";
import { GROUP_MAX_MEMBERS, chat } from "@/features/chat";
import { membership } from "@/features/membership";
import { isChapterAdmin, parseRoles } from "@/lib/access";
import type { Access, ChapterRole } from "@/lib/access";
import { DomainError } from "@/lib/domain-error";
import { mayRunGroups } from "./group-scope";

export type CreateGroupChatInput = {
  viewerUserId: string;
  viewerAccess: Access;
  title: string;
  chapterId: string;
  memberUserIds: string[];
  followsRole?: ChapterRole | null;
  announcementOnly?: boolean;
};

const countryOf = async (chapterId: string) => {
  const countryId = await chapters.getChapterCountryId(chapterId);
  if (countryId === null) throw new DomainError("unknownChapter");
  return countryId;
};

const runsGroupsIn = async (chapterId: string, userId: string) =>
  (await mayRunGroups([chapterId], [userId])).has(userId);

export async function createGroupChat({
  viewerUserId,
  viewerAccess,
  title,
  chapterId,
  memberUserIds,
  followsRole = null,
  announcementOnly = false,
}: CreateGroupChatInput): Promise<{ conversationId: string }> {
  const countryId = await countryOf(chapterId);
  if (!(await runsGroupsIn(chapterId, viewerUserId)))
    throw new DomainError("notOwner");
  if (
    followsRole !== null &&
    !isChapterAdmin(viewerAccess, chapterId, countryId)
  )
    throw new DomainError("notChapterMember");

  const roster = await membership.listMembersOfChapters([chapterId]);
  const inChapter = new Set(roster.map((m) => m.userId));

  if (memberUserIds.some((userId) => !inChapter.has(userId)))
    throw new DomainError("notReachable");

  const roleMemberUserIds =
    followsRole === null
      ? []
      : roster
          .filter((m) => parseRoles(m.role).includes(followsRole))
          .map((m) => m.userId);
  const members = [
    ...new Set([
      ...roleMemberUserIds.filter((userId) => userId !== viewerUserId),
      ...memberUserIds,
    ]),
  ];
  if (members.length > GROUP_MAX_MEMBERS)
    throw new DomainError("tooManyMembers");

  if (
    members.length === 1 &&
    (await blocks.isBlockedBetween(viewerUserId, members[0]))
  )
    throw new DomainError("unavailable");

  const conversation = await chat.createGroup({
    title,
    chapterId,
    createdByUserId: viewerUserId,
    memberUserIds: members,
    followsRole,
    roleMemberUserIds,
    announcementOnly,
  });
  return { conversationId: conversation.id };
}

export type GroupCandidate = {
  userId: string;
  name: string;
  email: string;
  roles: ChapterRole[];
};

export async function listGroupCandidates({
  viewerUserId,
  viewerAccess,
  chapterId,
}: Pick<
  CreateGroupChatInput,
  "viewerUserId" | "viewerAccess" | "chapterId"
>): Promise<{ people: GroupCandidate[]; tiesRoles: boolean }> {
  const countryId = await countryOf(chapterId);
  if (!(await runsGroupsIn(chapterId, viewerUserId)))
    throw new DomainError("notMember");

  const members = await membership.listMembersOfChapters([chapterId]);
  const people = members
    .filter((m) => m.userId !== viewerUserId)
    .map((m) => ({
      userId: m.userId,
      name: m.user.name,
      email: m.user.email,
      roles: parseRoles(m.role),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    people,
    tiesRoles: isChapterAdmin(viewerAccess, chapterId, countryId),
  };
}
