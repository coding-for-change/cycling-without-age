import { chat } from "@/features/chat/index";
import { createGroupChat } from "@/use-cases/chat/create-group-chat";
import {
  addGroupMembers,
  leaveGroupChat,
  removeGroupMember,
  renameGroupChat,
  setGroupManager,
  setGroupRole,
} from "@/use-cases/chat/manage-group-chat";
import { DomainError } from "@/lib/domain-error";
import {
  addGroupMembersAction,
  createGroupChatAction,
  leaveGroupAction,
  removeGroupMemberAction,
  renameGroupAction,
  setGroupManagerAction,
  setGroupRoleAction,
  toggleReactionAction,
} from "@/features/chat/actions";

jest.mock("@/lib/auth-guards", () => ({
  requireAuth: jest.fn(async () => ({
    user: { id: "user-bo" },
    access: { role: null, countryAdminOf: [], memberships: [] },
  })),
}));
jest.mock("@/lib/avatar", () => ({
  avatarSeed: (email: string) => email,
  avatarSvg: () => "<svg />",
}));
jest.mock("@/use-cases/chat/chat-inbox", () => ({ syncInbox: jest.fn() }));
jest.mock("@/use-cases/chat/start-direct-chat", () => ({
  searchPeople: jest.fn(),
  startDirectChatWithUser: jest.fn(),
}));
jest.mock("@/use-cases/chat/create-group-chat", () => ({
  createGroupChat: jest.fn(async () => ({ conversationId: "conv-1" })),
}));
jest.mock("@/use-cases/chat/manage-group-chat", () => ({
  addGroupMembers: jest.fn(async () => ({ added: ["a"] })),
  removeGroupMember: jest.fn(async () => {}),
  renameGroupChat: jest.fn(async ({ title }: { title: string }) => ({ title })),
  setGroupRole: jest.fn(async () => ({ added: 2 })),
  setGroupManager: jest.fn(async () => {}),
  leaveGroupChat: jest.fn(async () => {}),
}));
jest.mock("@/features/chat/index", () => ({
  ...jest.requireActual("@/features/chat/schemas"),
  chat: {
    toggleReaction: jest.fn(async () => []),
  },
}));

const toggleReaction = chat.toggleReaction as jest.Mock;
const createGroup = createGroupChat as jest.Mock;

beforeEach(() => jest.clearAllMocks());

describe("toggleReactionAction", () => {
  it("refuses a reaction that is not a single emoji", async () => {
    await expect(
      toggleReactionAction({ messageId: "m1", emoji: "thumbs" }),
    ).resolves.toEqual({ ok: false, error: "generic" });
    expect(toggleReaction).not.toHaveBeenCalled();
  });

  it("allows thirty reactions in ten seconds and parks the thirty-first", async () => {
    for (let i = 0; i < 30; i++) {
      await expect(
        toggleReactionAction({ messageId: `m${i}`, emoji: "👍" }),
      ).resolves.toEqual({ ok: true, reactions: [] });
    }

    await expect(
      toggleReactionAction({ messageId: "m31", emoji: "👍" }),
    ).resolves.toEqual({ ok: false, error: "rateLimited" });
    expect(toggleReaction).toHaveBeenCalledTimes(30);
  });
});

describe("createGroupChatAction", () => {
  it("hands the use case a single-line title", async () => {
    await expect(
      createGroupChatAction({
        title: "Saturday\n\n crew",
        chapterId: "c1",
        memberUserIds: ["a", "b"],
      }),
    ).resolves.toEqual({ ok: true, conversationId: "conv-1" });

    expect(createGroup).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Saturday crew" }),
    );
  });

  it("opens a group with just one other person", async () => {
    await expect(
      createGroupChatAction({
        title: "Coffee",
        chapterId: "c1",
        memberUserIds: ["a"],
      }),
    ).resolves.toEqual({ ok: true, conversationId: "conv-1" });
  });

  it("refuses a hand-picked group with nobody else in it", async () => {
    await expect(
      createGroupChatAction({
        title: "Alone",
        chapterId: "c1",
        memberUserIds: [],
      }),
    ).resolves.toEqual({ ok: false, error: "tooFew" });
    expect(createGroup).not.toHaveBeenCalled();
  });
});

describe("group info actions", () => {
  const renameGroup = renameGroupChat as jest.Mock;
  const add = addGroupMembers as jest.Mock;
  const remove = removeGroupMember as jest.Mock;
  const role = setGroupRole as jest.Mock;

  it("renames as the signed-in user, never as whoever the client names", async () => {
    await expect(
      renameGroupAction({
        conversationId: "conv-1",
        title: " Sunday \n crew ",
        userId: "user-someone-else",
      } as never),
    ).resolves.toEqual({ ok: true, title: "Sunday crew" });

    expect(renameGroup).toHaveBeenCalledWith({
      conversationId: "conv-1",
      title: "Sunday crew",
      viewerUserId: "user-bo",
      viewerAccess: { role: null, countryAdminOf: [], memberships: [] },
    });
  });

  it("refuses an empty name before it reaches the group", async () => {
    await expect(
      renameGroupAction({ conversationId: "conv-1", title: "  " }),
    ).resolves.toEqual({ ok: false, error: "generic" });
    expect(renameGroup).not.toHaveBeenCalled();
  });

  it("tells a member who did not start the group why", async () => {
    renameGroup.mockRejectedValueOnce(new DomainError("notOwner"));

    await expect(
      renameGroupAction({ conversationId: "conv-1", title: "Mine" }),
    ).resolves.toEqual({ ok: false, error: "notOwner" });
  });

  it("adds people as the signed-in user and reports how many joined", async () => {
    await expect(
      addGroupMembersAction({ conversationId: "conv-1", memberUserIds: ["a"] }),
    ).resolves.toEqual({ ok: true, added: 1 });

    expect(add).toHaveBeenCalledWith({
      viewerUserId: "user-bo",
      viewerAccess: { role: null, countryAdminOf: [], memberships: [] },
      conversationId: "conv-1",
      memberUserIds: ["a"],
    });
  });

  it("refuses an empty list of people", async () => {
    await expect(
      addGroupMembersAction({ conversationId: "conv-1", memberUserIds: [] }),
    ).resolves.toEqual({ ok: false, error: "generic" });
    expect(add).not.toHaveBeenCalled();
  });

  it("names the reason when someone from elsewhere is added", async () => {
    add.mockRejectedValueOnce(new DomainError("notReachable"));

    await expect(
      addGroupMembersAction({ conversationId: "conv-1", memberUserIds: ["x"] }),
    ).resolves.toEqual({ ok: false, error: "notReachable" });
  });

  it("names the reason when a group would grow too large", async () => {
    add.mockRejectedValueOnce(new DomainError("tooManyMembers"));

    await expect(
      addGroupMembersAction({ conversationId: "conv-1", memberUserIds: ["x"] }),
    ).resolves.toEqual({ ok: false, error: "tooMany" });
  });

  it("removes as the signed-in user", async () => {
    await expect(
      removeGroupMemberAction({ conversationId: "conv-1", memberUserId: "a" }),
    ).resolves.toEqual({ ok: true });

    expect(remove).toHaveBeenCalledWith({
      viewerUserId: "user-bo",
      viewerAccess: { role: null, countryAdminOf: [], memberships: [] },
      conversationId: "conv-1",
      memberUserId: "a",
    });
  });

  it("ties a group to a role with the session's access, and refuses unknown roles", async () => {
    await expect(
      setGroupRoleAction({ conversationId: "conv-1", role: "pilot" }),
    ).resolves.toEqual({ ok: true, added: 2 });
    expect(role).toHaveBeenCalledWith({
      viewerUserId: "user-bo",
      viewerAccess: { role: null, countryAdminOf: [], memberships: [] },
      conversationId: "conv-1",
      role: "pilot",
    });

    await expect(
      setGroupRoleAction({
        conversationId: "conv-1",
        role: "superadmin" as never,
      }),
    ).resolves.toEqual({ ok: false, error: "generic" });
    expect(role).toHaveBeenCalledTimes(1);
  });

  it("tells an owner who is no admin why the role stays", async () => {
    role.mockRejectedValueOnce(new DomainError("notChapterMember"));

    await expect(
      setGroupRoleAction({ conversationId: "conv-1", role: "pilot" }),
    ).resolves.toEqual({ ok: false, error: "notAdmin" });
  });

  it("parks a burst of group edits", async () => {
    for (let i = 0; i < 30; i++)
      await removeGroupMemberAction({
        conversationId: "conv-burst",
        memberUserId: `m${i}`,
      });

    await expect(
      removeGroupMemberAction({
        conversationId: "conv-burst",
        memberUserId: "x",
      }),
    ).resolves.toEqual({ ok: false, error: "rateLimited" });
  });
});

describe("manager actions", () => {
  const manager = setGroupManager as jest.Mock;
  const leave = leaveGroupChat as jest.Mock;

  beforeAll(() => jest.useFakeTimers({ now: Date.now() + 10 * 60_000 }));
  afterAll(() => jest.useRealTimers());

  it("makes someone a manager as the signed-in user", async () => {
    await expect(
      setGroupManagerAction({
        conversationId: "conv-1",
        memberUserId: "a",
        manager: true,
      }),
    ).resolves.toEqual({ ok: true });

    expect(manager).toHaveBeenCalledWith({
      viewerUserId: "user-bo",
      viewerAccess: { role: null, countryAdminOf: [], memberships: [] },
      conversationId: "conv-1",
      memberUserId: "a",
      manager: true,
    });
  });

  it("says why a sixth manager is refused", async () => {
    manager.mockRejectedValueOnce(new DomainError("tooManyManagers"));

    await expect(
      setGroupManagerAction({
        conversationId: "conv-1",
        memberUserId: "a",
        manager: true,
      }),
    ).resolves.toEqual({ ok: false, error: "tooManyManagers" });
  });

  it("leaves as the signed-in user with the chosen successor", async () => {
    await expect(
      leaveGroupAction({ conversationId: "conv-1", successorUserId: "heir" }),
    ).resolves.toEqual({ ok: true });

    expect(leave).toHaveBeenCalledWith({
      viewerUserId: "user-bo",
      conversationId: "conv-1",
      successorUserId: "heir",
    });
  });

  it("says why the last manager cannot just leave", async () => {
    leave.mockRejectedValueOnce(new DomainError("lastManager"));

    await expect(
      leaveGroupAction({ conversationId: "conv-1" }),
    ).resolves.toEqual({ ok: false, error: "lastManager" });
  });
});
