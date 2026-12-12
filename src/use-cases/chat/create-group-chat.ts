import { chapters } from "@/features/chapters";
import { chat } from "@/features/chat";
import { membership } from "@/features/membership";
import {
  isChapterAdmin,
  mayRunChatGroups,
  parseRoles,
  runsChatGroups,
} from "@/lib/access";
import type { Access, ChapterRole } from "@/lib/access";
import { DomainError } from "@/lib/domain-error";

export type CreateGroupChatInput = {
  viewerUserId: string;
  viewerAccess: Access;
  title: string;
  chapterId: string;
  memberUserIds: string[];
  announcementOnly?: boolean;
};

export async function createGroupChat({
  viewerUserId,
  viewerAccess,
  title,
  chapterId,
  memberUserIds,
  announcementOnly = false,
}: CreateGroupChatInput): Promise<{ conversationId: string }> {
  const countryId = await chapters.getChapterCountryId(chapterId);
  if (countryId === null) throw new DomainError("unknownChapter");

  const roster = await membership.listMembersOfChapters([chapterId]);
  const inChapter = new Set(roster.map((m) => m.userId));
  const admin = isChapterAdmin(viewerAccess, chapterId, countryId);

  const own = roster.find((m) => m.userId === viewerUserId);
  if (!own && !admin) throw new DomainError("notMember");
  if (!admin && !runsChatGroups(parseRoles(own?.role)))
    throw new DomainError("notOwner");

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
  viewerAccess,
  chapterId,
}: Pick<
  CreateGroupChatInput,
  "viewerUserId" | "viewerAccess" | "chapterId"
>): Promise<GroupCandidate[]> {
  const countryId = await chapters.getChapterCountryId(chapterId);
  if (countryId === null) throw new DomainError("unknownChapter");
  const roles =
    viewerAccess.memberships.find((m) => m.chapterId === chapterId)?.roles ??
    [];
  if (!mayRunChatGroups(viewerAccess, { chapterId, countryId, roles }))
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
