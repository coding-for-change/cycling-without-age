import { chat } from "@/features/chat";
import { profile } from "@/features/profile";
import { leaveChapterGroups } from "@/use-cases/chat/leave-chapter-groups";

jest.mock("@/features/chat", () => ({
  chat: { leaveGroupsOfChapter: jest.fn(async () => 2) },
}));
jest.mock("@/features/profile", () => ({
  profile: { getProfile: jest.fn() },
}));

const getProfile = profile.getProfile as jest.Mock;

beforeEach(() => jest.clearAllMocks());

describe("leaveChapterGroups", () => {
  it("takes the person out of the chapter's groups under their name", async () => {
    getProfile.mockResolvedValue({ name: "Piet" });

    await expect(
      leaveChapterGroups("user-piet", "chapter-muenchen"),
    ).resolves.toBe(2);

    expect(chat.leaveGroupsOfChapter).toHaveBeenCalledWith("chapter-muenchen", {
      userId: "user-piet",
      name: "Piet",
    });
  });

  it("still leaves for a deleted account, without a name", async () => {
    getProfile.mockResolvedValue(null);

    await leaveChapterGroups("user-gone", "chapter-muenchen");

    expect(chat.leaveGroupsOfChapter).toHaveBeenCalledWith("chapter-muenchen", {
      userId: "user-gone",
      name: "",
    });
  });
});
