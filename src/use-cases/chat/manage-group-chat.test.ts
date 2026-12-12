import { chapters } from "@/features/chapters";
import { chat } from "@/features/chat";
import { membership } from "@/features/membership";
import { profile } from "@/features/profile";
import type { Access } from "@/lib/access";
import {
  addGroupMembers,
  removeGroupMember,
  renameGroupChat,
  setGroupAnnouncement,
} from "@/use-cases/chat/manage-group-chat";

jest.mock("@/features/chapters", () => ({
  chapters: {
    getChapterCountryId: jest.fn(),
  },
}));
jest.mock("@/features/chat", () => ({
  chat: {
    getConversation: jest.fn(),
    addMembers: jest.fn(),
    removeMember: jest.fn(),
    renameGroup: jest.fn(),
    setAnnouncementOnly: jest.fn(),
  },
}));
jest.mock("@/features/membership", () => ({
  membership: { listMembersOfChapters: jest.fn() },
}));
jest.mock("@/features/profile", () => ({
  profile: { getProfiles: jest.fn() },
}));

const getConversation = chat.getConversation as jest.Mock;
const addMembers = chat.addMembers as jest.Mock;
const removeMember = chat.removeMember as jest.Mock;
const renameGroup = chat.renameGroup as jest.Mock;
const listMembersOfChapters = membership.listMembersOfChapters as jest.Mock;
const getChapterCountryId = chapters.getChapterCountryId as jest.Mock;
const getProfiles = profile.getProfiles as jest.Mock;

const OWNER = "user-owner";
const CONVERSATION = "conv-1";
const FAABORG = "chapter-faaborg";

const access = (patch: Partial<Access> = {}): Access => ({
  role: null,
  countryAdminOf: [],
  memberships: [],
  ...patch,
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
        { userId: "user-pia", name: "name-user-pia" },
        { userId: "user-gry", name: "name-user-gry" },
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

  it("still manages it while administering the chapter from outside", async () => {
    await addGroupMembers({
      viewerUserId: OWNER,
      viewerAccess: access({ countryAdminOf: ["country-dk"] }),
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
