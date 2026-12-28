import { admins } from "@/features/admins";
import { chapters } from "@/features/chapters";
import { chat } from "@/features/chat";
import { membership } from "@/features/membership";
import { profile } from "@/features/profile";
import { parseRoles } from "@/lib/access";
import type { Access } from "@/lib/access";
import { DomainError } from "@/lib/domain-error";
import { assertOpen } from "@/use-cases/chat/private-chat";
import {
  addGroupMembers,
  leaveGroupChat,
  removeGroupMember,
  renameGroupChat,
  setGroupAnnouncement,
  setGroupManager,
  setGroupRole,
  takeOverGroupChat,
} from "@/use-cases/chat/manage-group-chat";

jest.mock("@/features/admins", () => ({
  admins: { superadminsAmong: jest.fn(async () => new Set()) },
}));
jest.mock("@/use-cases/chat/private-chat", () => ({ assertOpen: jest.fn() }));
jest.mock("@/features/chapters", () => ({
  chapters: {
    getChapterCountryId: jest.fn(),
    listCountryAdmins: jest.fn(async () => []),
  },
}));
jest.mock("@/features/chat", () => ({
  chat: {
    getConversation: jest.fn(),
    addMembers: jest.fn(),
    removeMember: jest.fn(),
    renameGroup: jest.fn(),
    setAnnouncementOnly: jest.fn(),
    setFollowsRole: jest.fn(),
    setManager: jest.fn(),
    leaveGroup: jest.fn(),
    takeOver: jest.fn(),
    listMemberUserIds: jest.fn(),
  },
}));
jest.mock("@/features/membership", () => ({
  membership: { listMembersOfChapters: jest.fn(), getMembersRoles: jest.fn() },
}));
jest.mock("@/features/profile", () => ({
  profile: { getProfiles: jest.fn() },
}));

const getConversation = chat.getConversation as jest.Mock;
const addMembers = chat.addMembers as jest.Mock;
const removeMember = chat.removeMember as jest.Mock;
const renameGroup = chat.renameGroup as jest.Mock;
const setManager = chat.setManager as jest.Mock;
const leaveGroup = chat.leaveGroup as jest.Mock;
const setFollowsRole = chat.setFollowsRole as jest.Mock;
const listMembersOfChapters = membership.listMembersOfChapters as jest.Mock;
const getChapterCountryId = chapters.getChapterCountryId as jest.Mock;
const getProfiles = profile.getProfiles as jest.Mock;
const getMembersRoles = membership.getMembersRoles as jest.Mock;
const listMemberUserIds = chat.listMemberUserIds as jest.Mock;
const takeOver = chat.takeOver as jest.Mock;
const listCountryAdmins = chapters.listCountryAdmins as jest.Mock;
const superadminsAmong = admins.superadminsAmong as jest.Mock;

const OWNER = "user-owner";
const CONVERSATION = "conv-1";
const FAABORG = "chapter-faaborg";

const access = (patch: Partial<Access> = {}): Access => ({
  role: null,
  countryAdminOf: [],
  memberships: [],
  ...patch,
});
const ADMIN = access({
  memberships: [{ chapterId: FAABORG, roles: ["admin"] }],
});

const group = (patch: Record<string, unknown> = {}) => ({
  id: CONVERSATION,
  kind: "group",
  origin: "manual",
  chapterId: FAABORG,
  me: { role: "owner", lastReadSeq: 0, mutedUntil: null },
  ...patch,
});

beforeEach(() => {
  jest.clearAllMocks();
  getMembersRoles.mockImplementation(async (ids: string[]) => {
    const rows: { userId: string; role: string }[] =
      await listMembersOfChapters();
    return new Map(
      rows
        .filter((row) => ids.includes(row.userId))
        .map((row) => [row.userId, parseRoles(row.role)]),
    );
  });
  listMemberUserIds.mockResolvedValue([
    OWNER,
    "user-pia",
    "user-pål",
    "user-gry",
  ]);
  getConversation.mockResolvedValue(group());
  getChapterCountryId.mockResolvedValue("country-dk");
  listMembersOfChapters.mockResolvedValue([
    { userId: OWNER, role: "admin" },
    { userId: "user-pia", role: "pilot" },
    { userId: "user-pål", role: "pilot,admin" },
    { userId: "user-gry", role: "passenger" },
  ]);
  getProfiles.mockImplementation(async (ids: string[]) =>
    ids.map((id) => ({ id, name: `name-${id}` })),
  );
  addMembers.mockResolvedValue({ added: [] });
});

describe("addGroupMembers", () => {
  it("adds people of the group's chapter with their names", async () => {
    await addGroupMembers({
      viewerUserId: OWNER,
      viewerAccess: access(),
      conversationId: CONVERSATION,
      memberUserIds: ["user-pia", "user-gry", "user-pia", OWNER],
    });

    expect(addMembers).toHaveBeenCalledWith({
      conversationId: CONVERSATION,
      userId: OWNER,
      members: [
        { userId: "user-pia", name: "name-user-pia", roles: ["pilot"] },
        { userId: "user-gry", name: "name-user-gry", roles: ["passenger"] },
      ],
    });
  });

  it("refuses someone from another chapter", async () => {
    await expect(
      addGroupMembers({
        viewerUserId: OWNER,
        viewerAccess: access(),
        conversationId: CONVERSATION,
        memberUserIds: ["user-elsewhere"],
      }),
    ).rejects.toThrow("notReachable");
    expect(addMembers).not.toHaveBeenCalled();
  });

  it("refuses someone who is not in the group", async () => {
    getConversation.mockResolvedValue(null);

    await expect(
      addGroupMembers({
        viewerUserId: "user-stranger",
        viewerAccess: access(),
        conversationId: CONVERSATION,
        memberUserIds: ["user-pia"],
      }),
    ).rejects.toThrow("notMember");
    expect(listMembersOfChapters).not.toHaveBeenCalled();
  });

  it("refuses a member who did not start the group", async () => {
    getConversation.mockResolvedValue(
      group({ me: { role: "member", lastReadSeq: 0, mutedUntil: null } }),
    );

    await expect(
      addGroupMembers({
        viewerUserId: "user-pia",
        viewerAccess: access(),
        conversationId: CONVERSATION,
        memberUserIds: ["user-gry"],
      }),
    ).rejects.toThrow("notOwner");
  });

  it("leaves ride chats to their ride", async () => {
    getConversation.mockResolvedValue(group({ origin: "ride" }));

    await expect(
      addGroupMembers({
        viewerUserId: OWNER,
        viewerAccess: access(),
        conversationId: CONVERSATION,
        memberUserIds: ["user-gry"],
      }),
    ).rejects.toThrow("notOwner");
  });
});

describe("removeGroupMember", () => {
  it("removes the member under their name", async () => {
    await removeGroupMember({
      viewerUserId: OWNER,
      viewerAccess: access(),
      conversationId: CONVERSATION,
      memberUserId: "user-pia",
    });

    expect(removeMember).toHaveBeenCalledWith({
      conversationId: CONVERSATION,
      userId: OWNER,
      member: { userId: "user-pia", name: "name-user-pia" },
    });
  });

  it("refuses a member who did not start the group", async () => {
    getConversation.mockResolvedValue(
      group({ me: { role: "member", lastReadSeq: 0, mutedUntil: null } }),
    );

    await expect(
      removeGroupMember({
        viewerUserId: "user-pia",
        viewerAccess: access(),
        conversationId: CONVERSATION,
        memberUserId: OWNER,
      }),
    ).rejects.toThrow("notOwner");
    expect(removeMember).not.toHaveBeenCalled();
  });
});

describe("setGroupRole", () => {
  it("ties the group to a role with every holder, the owner too", async () => {
    await setGroupRole({
      viewerUserId: OWNER,
      viewerAccess: ADMIN,
      conversationId: CONVERSATION,
      role: "pilot",
    });

    expect(setFollowsRole).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: CONVERSATION,
        userId: OWNER,
        role: "pilot",
        holderUserIds: ["user-pia", "user-pål"],
      }),
    );
  });

  it("hands the facade a way to name whoever comes and goes", async () => {
    await setGroupRole({
      viewerUserId: OWNER,
      viewerAccess: ADMIN,
      conversationId: CONVERSATION,
      role: "pilot",
    });

    const { namesOf } = setFollowsRole.mock.calls[0][0];
    await expect(namesOf(["user-pia"])).resolves.toEqual(
      new Map([["user-pia", "name-user-pia"]]),
    );
  });

  it("lets a country admin of the chapter's country tie it", async () => {
    await setGroupRole({
      viewerUserId: OWNER,
      viewerAccess: access({ countryAdminOf: ["country-dk"] }),
      conversationId: CONVERSATION,
      role: "admin",
    });

    expect(setFollowsRole).toHaveBeenCalled();
  });

  it("keeps an owner who is no admin from tying it to a role", async () => {
    await expect(
      setGroupRole({
        viewerUserId: OWNER,
        viewerAccess: access({
          memberships: [{ chapterId: FAABORG, roles: ["pilot"] }],
        }),
        conversationId: CONVERSATION,
        role: "pilot",
      }),
    ).rejects.toThrow("notChapterMember");
    expect(setFollowsRole).not.toHaveBeenCalled();
  });

  it("keeps an admin of another chapter from tying it to a role", async () => {
    await expect(
      setGroupRole({
        viewerUserId: OWNER,
        viewerAccess: access({
          memberships: [{ chapterId: "chapter-odense", roles: ["admin"] }],
          countryAdminOf: ["country-de"],
        }),
        conversationId: CONVERSATION,
        role: "pilot",
      }),
    ).rejects.toThrow("notChapterMember");
  });

  it("lets an admin of the chapter untie it", async () => {
    await setGroupRole({
      viewerUserId: OWNER,
      viewerAccess: ADMIN,
      conversationId: CONVERSATION,
      role: null,
    });

    expect(setFollowsRole).toHaveBeenCalledWith(
      expect.objectContaining({ role: null, holderUserIds: [] }),
    );
  });

  it("keeps a manager who is no admin from untying it, since the role is an admin's choice", async () => {
    await expect(
      setGroupRole({
        viewerUserId: OWNER,
        viewerAccess: access(),
        conversationId: CONVERSATION,
        role: null,
      }),
    ).rejects.toThrow("notChapterMember");
    expect(setFollowsRole).not.toHaveBeenCalled();
  });

  it("refuses a member who did not start the group", async () => {
    getConversation.mockResolvedValue(
      group({ me: { role: "member", lastReadSeq: 0, mutedUntil: null } }),
    );

    await expect(
      setGroupRole({
        viewerUserId: "user-pål",
        viewerAccess: ADMIN,
        conversationId: CONVERSATION,
        role: "pilot",
      }),
    ).rejects.toThrow("notOwner");
    expect(setFollowsRole).not.toHaveBeenCalled();
  });
});

describe("an owner who no longer belongs to the chapter", () => {
  beforeEach(() =>
    listMembersOfChapters.mockResolvedValue([
      { userId: "user-pia", role: "pilot" },
    ]),
  );

  it("may not add people any more", async () => {
    await expect(
      addGroupMembers({
        viewerUserId: OWNER,
        viewerAccess: access(),
        conversationId: CONVERSATION,
        memberUserIds: ["user-pia"],
      }),
    ).rejects.toThrow("notOwner");
    expect(addMembers).not.toHaveBeenCalled();
  });

  it("may not remove people any more", async () => {
    await expect(
      removeGroupMember({
        viewerUserId: OWNER,
        viewerAccess: access(),
        conversationId: CONVERSATION,
        memberUserId: "user-pia",
      }),
    ).rejects.toThrow("notOwner");
    expect(removeMember).not.toHaveBeenCalled();
  });

  it("may not rename the group any more", async () => {
    await expect(
      renameGroupChat({
        viewerUserId: OWNER,
        viewerAccess: access(),
        conversationId: CONVERSATION,
        title: "Still mine",
      }),
    ).rejects.toThrow("notOwner");
    expect(renameGroup).not.toHaveBeenCalled();
  });

  it("may not even untie it", async () => {
    await expect(
      setGroupRole({
        viewerUserId: OWNER,
        viewerAccess: access(),
        conversationId: CONVERSATION,
        role: null,
      }),
    ).rejects.toThrow("notOwner");
    expect(setFollowsRole).not.toHaveBeenCalled();
  });

  it("still manages it while administering the chapter from outside", async () => {
    listCountryAdmins.mockResolvedValueOnce([{ userId: OWNER }]);

    await addGroupMembers({
      viewerUserId: OWNER,
      viewerAccess: access(),
      conversationId: CONVERSATION,
      memberUserIds: ["user-pia"],
    });

    expect(addMembers).toHaveBeenCalled();
  });
});

describe("renameGroupChat", () => {
  it("renames as the owner", async () => {
    renameGroup.mockResolvedValue({ title: "Sunday crew" });

    await expect(
      renameGroupChat({
        viewerUserId: OWNER,
        viewerAccess: access(),
        conversationId: CONVERSATION,
        title: "Sunday crew",
      }),
    ).resolves.toEqual({ title: "Sunday crew" });
    expect(renameGroup).toHaveBeenCalledWith({
      conversationId: CONVERSATION,
      userId: OWNER,
      title: "Sunday crew",
    });
  });

  it("lets no title through to someone who blocked the owner", async () => {
    (assertOpen as jest.Mock).mockRejectedValueOnce(
      new DomainError("unavailable"),
    );

    await expect(
      renameGroupChat({
        viewerUserId: OWNER,
        viewerAccess: access(),
        conversationId: CONVERSATION,
        title: "Answer me",
      }),
    ).rejects.toThrow("unavailable");
    expect(renameGroup).not.toHaveBeenCalled();
  });

  it("refuses a member who did not start the group", async () => {
    getConversation.mockResolvedValue(
      group({ me: { role: "member", lastReadSeq: 0, mutedUntil: null } }),
    );

    await expect(
      renameGroupChat({
        viewerUserId: "user-pia",
        viewerAccess: access(),
        conversationId: CONVERSATION,
        title: "Mine",
      }),
    ).rejects.toThrow("notOwner");
  });
});

describe("setGroupManager", () => {
  it("names who becomes a manager", async () => {
    await setGroupManager({
      viewerUserId: OWNER,
      viewerAccess: access(),
      conversationId: CONVERSATION,
      memberUserId: "user-pia",
      manager: true,
    });

    expect(setManager).toHaveBeenCalledWith({
      conversationId: CONVERSATION,
      userId: OWNER,
      member: { userId: "user-pia", name: "name-user-pia" },
      manager: true,
    });
  });

  it("refuses a member who does not manage the group", async () => {
    getConversation.mockResolvedValue(
      group({ me: { role: "member", lastReadSeq: 0, mutedUntil: null } }),
    );

    await expect(
      setGroupManager({
        viewerUserId: "user-pia",
        viewerAccess: access(),
        conversationId: CONVERSATION,
        memberUserId: "user-pia",
        manager: true,
      }),
    ).rejects.toThrow("notOwner");
    expect(setManager).not.toHaveBeenCalled();
  });

  it("refuses a manager who has left the chapter", async () => {
    listMembersOfChapters.mockResolvedValue([
      { userId: "user-pia", role: "pilot" },
    ]);

    await expect(
      setGroupManager({
        viewerUserId: OWNER,
        viewerAccess: access(),
        conversationId: CONVERSATION,
        memberUserId: "user-pia",
        manager: true,
      }),
    ).rejects.toThrow("notOwner");
  });
});

describe("leaveGroupChat", () => {
  it("leaves without anyone to name, telling the group who could take over", async () => {
    await leaveGroupChat({
      viewerUserId: "user-pia",
      conversationId: CONVERSATION,
    });

    expect(getProfiles).not.toHaveBeenCalled();
    expect(leaveGroup).toHaveBeenCalledWith({
      conversationId: CONVERSATION,
      userId: "user-pia",
      successor: undefined,
      eligibleUserIds: [OWNER, "user-pia", "user-pål"],
    });
  });

  it("hands over under the successor's name", async () => {
    await leaveGroupChat({
      viewerUserId: OWNER,
      conversationId: CONVERSATION,
      successorUserId: "user-pia",
    });

    expect(leaveGroup).toHaveBeenCalledWith(
      expect.objectContaining({
        successor: { userId: "user-pia", name: "name-user-pia" },
      }),
    );
  });

  it("refuses someone outside the group", async () => {
    getConversation.mockResolvedValue(null);

    await expect(
      leaveGroupChat({ viewerUserId: "user-x", conversationId: CONVERSATION }),
    ).rejects.toThrow("notMember");
    expect(leaveGroup).not.toHaveBeenCalled();
  });
});

describe("passengers", () => {
  it("cannot be made a manager", async () => {
    await expect(
      setGroupManager({
        viewerUserId: OWNER,
        viewerAccess: access(),
        conversationId: CONVERSATION,
        memberUserId: "user-gry",
        manager: true,
      }),
    ).rejects.toThrow("notEligible");
    expect(setManager).not.toHaveBeenCalled();
  });

  it("can still be stepped down, should one manage from before", async () => {
    await setGroupManager({
      viewerUserId: OWNER,
      viewerAccess: access(),
      conversationId: CONVERSATION,
      memberUserId: "user-gry",
      manager: false,
    });

    expect(setManager).toHaveBeenCalledWith(
      expect.objectContaining({ manager: false }),
    );
  });

  it("no longer run a group they manage from before", async () => {
    listMembersOfChapters.mockResolvedValue([
      { userId: OWNER, role: "passenger" },
      { userId: "user-pia", role: "pilot" },
    ]);

    await expect(
      addGroupMembers({
        viewerUserId: OWNER,
        viewerAccess: access(),
        conversationId: CONVERSATION,
        memberUserIds: ["user-pia"],
      }),
    ).rejects.toThrow("notOwner");
    expect(addMembers).not.toHaveBeenCalled();
  });
});

describe("takeOverGroupChat", () => {
  const unmanaged = () =>
    getConversation.mockResolvedValue(
      group({ me: { role: "member", lastReadSeq: 0, mutedUntil: null } }),
    );

  it("lets an admin of the chapter who is in the group take it over", async () => {
    unmanaged();

    await takeOverGroupChat({
      viewerUserId: OWNER,
      viewerAccess: ADMIN,
      conversationId: CONVERSATION,
    });

    expect(takeOver).toHaveBeenCalledWith(CONVERSATION, {
      userId: OWNER,
      name: "name-user-owner",
    });
  });

  it("lets a country admin of the chapter's country take it over", async () => {
    unmanaged();

    await takeOverGroupChat({
      viewerUserId: OWNER,
      viewerAccess: access({ countryAdminOf: ["country-dk"] }),
      conversationId: CONVERSATION,
    });

    expect(takeOver).toHaveBeenCalled();
  });

  it("keeps a pilot from taking a group over", async () => {
    unmanaged();

    await expect(
      takeOverGroupChat({
        viewerUserId: "user-pia",
        viewerAccess: access({
          memberships: [{ chapterId: FAABORG, roles: ["pilot"] }],
        }),
        conversationId: CONVERSATION,
      }),
    ).rejects.toThrow("notChapterMember");
    expect(takeOver).not.toHaveBeenCalled();
  });

  it("keeps an admin of another chapter from taking it over", async () => {
    unmanaged();

    await expect(
      takeOverGroupChat({
        viewerUserId: OWNER,
        viewerAccess: access({
          memberships: [{ chapterId: "chapter-odense", roles: ["admin"] }],
        }),
        conversationId: CONVERSATION,
      }),
    ).rejects.toThrow("notChapterMember");
  });

  it("keeps an admin outside the group out", async () => {
    getConversation.mockResolvedValue(null);

    await expect(
      takeOverGroupChat({
        viewerUserId: OWNER,
        viewerAccess: ADMIN,
        conversationId: CONVERSATION,
      }),
    ).rejects.toThrow("notMember");
    expect(takeOver).not.toHaveBeenCalled();
  });

  it("leaves ride chats to their ride", async () => {
    getConversation.mockResolvedValue(group({ origin: "ride" }));

    await expect(
      takeOverGroupChat({
        viewerUserId: OWNER,
        viewerAccess: ADMIN,
        conversationId: CONVERSATION,
      }),
    ).rejects.toThrow("notChapterMember");
  });
});

describe("who may take over when a manager leaves", () => {
  it("counts a country admin in the group, though not a member of the chapter", async () => {
    listMemberUserIds.mockResolvedValue([OWNER, "user-gry", "user-country"]);
    listCountryAdmins.mockResolvedValue([{ userId: "user-country" }]);

    await leaveGroupChat({ viewerUserId: OWNER, conversationId: CONVERSATION });

    expect(leaveGroup.mock.calls[0][0].eligibleUserIds.sort()).toEqual(
      [OWNER, "user-country"].sort(),
    );
  });

  it("counts a superadmin in the group", async () => {
    listMemberUserIds.mockResolvedValue([OWNER, "user-gry", "user-super"]);
    superadminsAmong.mockImplementation(
      async (ids: string[]) => new Set(ids.filter((id) => id === "user-super")),
    );

    await leaveGroupChat({ viewerUserId: OWNER, conversationId: CONVERSATION });

    expect(leaveGroup.mock.calls[0][0].eligibleUserIds).toContain("user-super");
    expect(leaveGroup.mock.calls[0][0].eligibleUserIds).not.toContain(
      "user-gry",
    );
  });
});

describe("setGroupAnnouncement", () => {
  const announce = (on: boolean) =>
    setGroupAnnouncement({
      viewerUserId: OWNER,
      viewerAccess: access(),
      conversationId: CONVERSATION,
      on,
    });

  it("lets the owner switch announcements on", async () => {
    await announce(true);

    expect(chat.setAnnouncementOnly).toHaveBeenCalledWith({
      conversationId: CONVERSATION,
      userId: OWNER,
      on: true,
    });
  });

  it("leaves a ride chat alone", async () => {
    getConversation.mockResolvedValue(group({ origin: "ride" }));

    await expect(announce(true)).rejects.toThrow("notOwner");
    expect(chat.setAnnouncementOnly).not.toHaveBeenCalled();
  });

  it("refuses an owner who is only a passenger now", async () => {
    listMembersOfChapters.mockResolvedValue([
      { userId: OWNER, role: "passenger" },
    ]);

    await expect(announce(false)).rejects.toThrow("notOwner");
    expect(chat.setAnnouncementOnly).not.toHaveBeenCalled();
  });
});
