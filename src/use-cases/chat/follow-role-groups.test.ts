import { chat } from "@/features/chat";
import { membership } from "@/features/membership";
import { profile } from "@/features/profile";
import { followRoleGroups } from "@/use-cases/chat/follow-role-groups";

jest.mock("@/features/chat", () => ({ chat: { followRoleChange: jest.fn() } }));
jest.mock("@/features/membership", () => ({
  membership: { getMemberRoles: jest.fn() },
}));
jest.mock("@/features/profile", () => ({
  profile: { getProfile: jest.fn() },
}));

const followRoleChange = chat.followRoleChange as jest.Mock;
const getMemberRoles = membership.getMemberRoles as jest.Mock;
const getProfile = profile.getProfile as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  getProfile.mockResolvedValue({ name: "Pia" });
  getMemberRoles.mockResolvedValue(["pilot"]);
  followRoleChange.mockResolvedValue(false);
});

describe("followRoleGroups", () => {
  it("hands the roles the person holds now to the chapter's role groups", async () => {
    await followRoleGroups("user-pia", "chapter-faaborg");

    expect(followRoleChange).toHaveBeenCalledWith({
      chapterId: "chapter-faaborg",
      userId: "user-pia",
      roles: ["pilot"],
      name: "Pia",
    });
    expect(followRoleChange).toHaveBeenCalledTimes(1);
  });

  it("reads the roles again after a change, so a change made meanwhile lands too", async () => {
    followRoleChange.mockResolvedValueOnce(true);
    getMemberRoles
      .mockResolvedValueOnce(["pilot"])
      .mockResolvedValueOnce(["passenger"]);

    await followRoleGroups("user-pia", "chapter-faaborg");

    expect(followRoleChange).toHaveBeenCalledTimes(2);
    expect(followRoleChange.mock.calls[1][0].roles).toEqual(["passenger"]);
  });

  it("stops after a few rounds even if something keeps changing", async () => {
    followRoleChange.mockResolvedValue(true);

    await followRoleGroups("user-pia", "chapter-faaborg");

    expect(followRoleChange).toHaveBeenCalledTimes(3);
  });
});
