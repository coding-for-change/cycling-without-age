import { chat } from "@/features/chat";
import { profile } from "@/features/profile";
import { mayRunGroups } from "@/use-cases/chat/group-scope";
import { reviewGroupManagers } from "@/use-cases/chat/review-group-managers";

jest.mock("@/features/chat", () => ({
  chat: { listGroupsManagedBy: jest.fn(), stepDown: jest.fn() },
}));
jest.mock("@/use-cases/chat/group-scope", () => ({
  ...jest.requireActual("@/use-cases/chat/group-scope"),
  mayRunGroups: jest.fn(),
}));
jest.mock("@/features/profile", () => ({
  profile: { getProfile: jest.fn() },
}));

const getProfile = profile.getProfile as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  getProfile.mockResolvedValue({ name: "Pia" });
});

describe("reviewGroupManagers", () => {
  const listGroupsManagedBy = chat.listGroupsManagedBy as jest.Mock;
  const stepDown = chat.stepDown as jest.Mock;
  const mayRun = mayRunGroups as jest.Mock;

  it("steps someone down where they may no longer run the group, and only there", async () => {
    listGroupsManagedBy.mockResolvedValue([
      { conversationId: "conv-faaborg", chapterId: "chapter-faaborg" },
      { conversationId: "conv-odense", chapterId: "chapter-odense" },
    ]);
    mayRun.mockImplementation(async (chapterIds: string[]) =>
      chapterIds[0] === "chapter-odense"
        ? new Set(["user-pia"])
        : new Set<string>(),
    );

    await reviewGroupManagers("user-pia");

    expect(stepDown).toHaveBeenCalledTimes(1);
    expect(stepDown).toHaveBeenCalledWith("conv-faaborg", {
      userId: "user-pia",
      name: "Pia",
    });
  });

  it("does nothing for someone who manages no group", async () => {
    listGroupsManagedBy.mockResolvedValue([]);

    await reviewGroupManagers("user-pia");

    expect(getProfile).not.toHaveBeenCalled();
    expect(stepDown).not.toHaveBeenCalled();
  });
});
