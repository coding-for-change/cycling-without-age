import { chat } from "@/features/chat";
import { profile } from "@/features/profile";

export async function leaveChapterGroups(userId: string, chapterId: string) {
  const name = (await profile.getProfile(userId))?.name ?? "";
  return chat.leaveGroupsOfChapter(chapterId, { userId, name });
}
