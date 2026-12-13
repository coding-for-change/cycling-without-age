import { chapters } from "@/features/chapters";
import { chat } from "@/features/chat";
import { membership } from "@/features/membership";
import { parseRoles } from "@/lib/access";
import type { Access, ChapterRole } from "@/lib/access";
import { DomainError } from "@/lib/domain-error";
import { mayRunGroups } from "./group-scope";

export type CreateGroupChatInput = {
  viewerUserId: string;
  viewerAccess: Access;
  title: string;
  chapterId: string;
  memberUserIds: string[];
  announcementOnly?: boolean;
};

const runsGroupsIn = async (chapterId: string, userId: string) => {
  const countryId = await chapters.getChapterCountryId(chapterId);
  if (countryId === null) throw new DomainError("unknownChapter");
  return (await mayRunGroups([chapterId], [userId])).has(userId);
};

export async function createGroupChat({
  viewerUserId,
  title,
  chapterId,
  memberUserIds,
  announcementOnly = false,
}: CreateGroupChatInput): Promise<{ conversationId: string }> {
  if (!(await runsGroupsIn(chapterId, viewerUserId)))
    throw new DomainError("notOwner");

  const roster = await membership.listMembersOfChapters([chapterId]);
  const inChapter = new Set(roster.map((m) => m.userId));

  if (memberUserIds.some((userId) => !inChapter.has(userId)))
    throw new DomainError("notReachable");

  const conversation = await chat.createGroup({
    title,
    chapterId,
    createdByUserId: viewerUserId,
    memberUserIds,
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
  chapterId,
}: Pick<
  CreateGroupChatInput,
  "viewerUserId" | "viewerAccess" | "chapterId"
>): Promise<GroupCandidate[]> {
  if (!(await runsGroupsIn(chapterId, viewerUserId)))
    throw new DomainError("notMember");

  const members = await membership.listMembersOfChapters([chapterId]);
  return members
    .filter((m) => m.userId !== viewerUserId)
    .map((m) => ({
      userId: m.userId,
      name: m.user.name,
      email: m.user.email,
      roles: parseRoles(m.role),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
