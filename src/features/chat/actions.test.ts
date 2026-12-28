import { DomainError } from "@/lib/domain-error";
import { requireAuth } from "@/lib/auth-guards";
import * as write from "@/use-cases/chat/write-message";
import {
  createGroupChat,
  listGroupCandidates,
} from "@/use-cases/chat/create-group-chat";
import { searchPeople } from "@/use-cases/chat/start-direct-chat";
import {
  addGroupMembers,
  leaveGroupChat,
  removeGroupMember,
  renameGroupChat,
  setGroupAnnouncement,
  setGroupManager,
  takeOverGroupChat,
  setGroupRole,
} from "@/use-cases/chat/manage-group-chat";
import {
  addGroupMembersAction,
  createGroupChatAction,
  editMessageAction,
  listGroupCandidatesAction,
  searchPeopleAction,
  leaveGroupAction,
  removeGroupMemberAction,
  renameGroupAction,
  sendMessageAction,
  setAnnouncementOnlyAction,
  setGroupManagerAction,
  takeOverGroupAction,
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
  listGroupCandidates: jest.fn(),
}));
jest.mock("@/use-cases/chat/manage-group-chat", () => ({
  addGroupMembers: jest.fn(async () => ({ added: ["a"] })),
  removeGroupMember: jest.fn(async () => {}),
  renameGroupChat: jest.fn(async ({ title }: { title: string }) => ({ title })),
  setGroupAnnouncement: jest.fn(async () => {}),
  setGroupRole: jest.fn(async () => ({ added: 2 })),
  setGroupManager: jest.fn(async () => {}),
  leaveGroupChat: jest.fn(async () => {}),
  takeOverGroupChat: jest.fn(async () => {}),
}));
jest.mock("@/features/chat/index", () => ({
  ...jest.requireActual("@/features/chat/schemas"),
  chat: {},
}));
jest.mock("@/use-cases/chat/write-message", () => ({
  toggleReaction: jest.fn(async () => []),
  sendMessage: jest.fn(async () => ({ id: "m1" })),
  editMessage: jest.fn(async () => ({ id: "m1" })),
}));

const toggleReaction = write.toggleReaction as jest.Mock;
const sendMessage = write.sendMessage as jest.Mock;
const editMessage = write.editMessage as jest.Mock;
const createGroup = createGroupChat as jest.Mock;
const candidates = listGroupCandidates as jest.Mock;
const search = searchPeople as jest.Mock;
const auth = requireAuth as jest.Mock;

const signedInAs = (userId: string) =>
  auth.mockResolvedValue({
    user: { id: userId },
    access: { role: null, countryAdminOf: [], memberships: [] },
  });

beforeEach(() => jest.clearAllMocks());

describe("sendMessageAction", () => {
  it("asks once about a flagged word, naming it, and then lets it through", async () => {
    const draft = { conversationId: "c1", text: "You CUNT", clientId: "k1" };

    await expect(sendMessageAction(draft)).resolves.toEqual({
      ok: false,
      error: "flagged",
      word: "CUNT",
    });
    expect(sendMessage).not.toHaveBeenCalled();

    await expect(
      sendMessageAction({ ...draft, anyway: true }),
    ).resolves.toMatchObject({ ok: true });
    expect(sendMessage).toHaveBeenCalledWith({ ...draft, senderId: "user-bo" });
  });

  it("refuses a message of only spaces before it goes any further", async () => {
    await expect(
      sendMessageAction({ conversationId: "c1", text: "   ", clientId: "k1" }),
    ).resolves.toEqual({ ok: false, error: "generic" });
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("hands on the trimmed text", async () => {
    await sendMessageAction({
      conversationId: "c1",
      text: "  hello  ",
      clientId: "k1",
    });
    expect(sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ text: "hello", senderId: "user-bo" }),
    );
  });
});

describe("editMessageAction", () => {
  it("refuses an edit to only spaces before it reaches the facade", async () => {
    await expect(
      editMessageAction({ messageId: "m1", text: " \n " }),
    ).resolves.toEqual({ ok: false, error: "generic" });
    expect(editMessage).not.toHaveBeenCalled();
  });
});

it("tells the sender only that a private chat is unavailable", async () => {
  sendMessage.mockRejectedValueOnce(new DomainError("unavailable"));

  await expect(
    sendMessageAction({ conversationId: "c1", text: "Hi", clientId: "k1" }),
  ).resolves.toEqual({ ok: false, error: "unavailable" });
});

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
  it("says when a group for two is refused", async () => {
    createGroup.mockRejectedValueOnce(new DomainError("unavailable"));

    await expect(
      createGroupChatAction({
        title: "Answer me",
        chapterId: "c1",
        memberUserIds: ["a"],
      }),
    ).resolves.toEqual({ ok: false, error: "unavailable" });
  });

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

describe("createGroupChatAction for someone who may not start groups", () => {
  beforeEach(() => signedInAs("user-cleo"));
  afterAll(() => signedInAs("user-bo"));

  it("passes the announcement choice on", async () => {
    await createGroupChatAction({
      title: "News",
      chapterId: "c1",
      memberUserIds: ["a"],
      announcementOnly: true,
    });

    expect(createGroup).toHaveBeenCalledWith(
      expect.objectContaining({ announcementOnly: true }),
    );
  });

  it("hands the chosen role on to the use case", async () => {
    await createGroupChatAction({
      title: "All pilots",
      chapterId: "c1",
      memberUserIds: ["a"],
      followsRole: "pilot",
    });

    expect(createGroup).toHaveBeenCalledWith(
      expect.objectContaining({ followsRole: "pilot", memberUserIds: ["a"] }),
    );
  });

  it("lets a role group start with nobody picked by hand", async () => {
    await expect(
      createGroupChatAction({
        title: "All passengers",
        chapterId: "c1",
        memberUserIds: [],
        followsRole: "passenger",
      }),
    ).resolves.toEqual({ ok: true, conversationId: "conv-1" });
  });

  it("tells a pilot that only admins tie a group to a role", async () => {
    createGroup.mockRejectedValueOnce(new DomainError("notChapterMember"));

    await expect(
      createGroupChatAction({
        title: "All pilots",
        chapterId: "c1",
        memberUserIds: [],
        followsRole: "pilot",
      }),
    ).resolves.toEqual({ ok: false, error: "rolesAdminOnly" });
  });

  it("tells a passenger that only pilots and admins start groups", async () => {
    createGroup.mockRejectedValueOnce(new DomainError("notOwner"));

    await expect(
      createGroupChatAction({
        title: "Coffee",
        chapterId: "c1",
        memberUserIds: ["a"],
      }),
    ).resolves.toEqual({ ok: false, error: "notAllowed" });
  });
});

describe("listGroupCandidatesAction", () => {
  beforeEach(() => signedInAs("user-dora"));
  afterAll(() => signedInAs("user-bo"));

  it("sends names, avatars and roles, never an email", async () => {
    candidates.mockResolvedValue({
      people: [
        {
          userId: "user-anna",
          name: "Anna",
          email: "anna@example.org",
          roles: ["pilot", "admin"],
        },
      ],
      tiesRoles: false,
    });

    const result = await listGroupCandidatesAction({ chapterId: "c1" });

    expect(result).toEqual({
      ok: true,
      tiesRoles: false,
      people: [
        {
          userId: "user-anna",
          name: "Anna",
          avatarSvg: "<svg />",
          subtitle: null,
          roles: ["pilot", "admin"],
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain("anna@example.org");
    expect(candidates).toHaveBeenCalledWith(
      expect.objectContaining({ viewerUserId: "user-dora", chapterId: "c1" }),
    );
  });

  it.each(["notMember", "unknownChapter"] as const)(
    "answers %s with notAllowed, so the picker falls back to search quietly",
    async (code) => {
      candidates.mockRejectedValue(new DomainError(code));

      await expect(
        listGroupCandidatesAction({ chapterId: "c1" }),
      ).resolves.toEqual({ ok: false, error: "notAllowed" });
    },
  );

  it("allows thirty rosters a minute and parks the thirty-first", async () => {
    signedInAs("user-eli");
    candidates.mockResolvedValue({ people: [], tiesRoles: false });

    for (let i = 0; i < 30; i++)
      await expect(
        listGroupCandidatesAction({ chapterId: "c1" }),
      ).resolves.toMatchObject({ ok: true });

    await expect(
      listGroupCandidatesAction({ chapterId: "c1" }),
    ).resolves.toEqual({ ok: false, error: "rateLimited" });
    expect(candidates).toHaveBeenCalledTimes(30);
  });
});

describe("searchPeopleAction", () => {
  beforeEach(() => {
    signedInAs("user-finn");
    search.mockResolvedValue([]);
  });
  afterAll(() => signedInAs("user-bo"));

  it("keeps a group search to the chosen chapter", async () => {
    await searchPeopleAction({ query: "Ma", chapterId: "c1" });

    expect(search).toHaveBeenCalledWith(
      expect.objectContaining({ query: "Ma", chapterId: "c1" }),
    );
  });

  it("searches every shared chapter for a direct chat", async () => {
    await searchPeopleAction({ query: "Ma" });

    expect(search).toHaveBeenCalledWith(
      expect.objectContaining({ query: "Ma", chapterId: undefined }),
    );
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

describe("setAnnouncementOnlyAction", () => {
  const announce = setGroupAnnouncement as jest.Mock;

  beforeEach(() => signedInAs("user-gus"));
  afterAll(() => signedInAs("user-bo"));

  it("switches as the signed-in user", async () => {
    await expect(
      setAnnouncementOnlyAction({ conversationId: "conv-1", on: true }),
    ).resolves.toEqual({ ok: true });
    expect(announce).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: "conv-1",
        on: true,
        viewerUserId: "user-gus",
      }),
    );
  });

  it("tells an owner who may no longer run the group why, not that they left it", async () => {
    announce.mockRejectedValueOnce(new DomainError("notOwner"));

    await expect(
      setAnnouncementOnlyAction({ conversationId: "conv-1", on: true }),
    ).resolves.toEqual({ ok: false, error: "notOwner" });
  });

  it("names a group too large to open up again", async () => {
    announce.mockRejectedValueOnce(new DomainError("aboveThreshold"));

    await expect(
      setAnnouncementOnlyAction({ conversationId: "conv-1", on: false }),
    ).resolves.toEqual({ ok: false, error: "aboveThreshold" });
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
  it("takes a group over as the signed-in user", async () => {
    await expect(
      takeOverGroupAction({ conversationId: "conv-1" }),
    ).resolves.toEqual({ ok: true });

    expect(takeOverGroupChat).toHaveBeenCalledWith({
      viewerUserId: "user-bo",
      viewerAccess: { role: null, countryAdminOf: [], memberships: [] },
      conversationId: "conv-1",
    });
  });

  it.each([
    ["notChapterMember", "notAdmin"],
    ["stillManaged", "stillManaged"],
    ["notMember", "notMember"],
  ] as const)("names why a takeover is refused: %s", async (code, error) => {
    (takeOverGroupChat as jest.Mock).mockRejectedValueOnce(
      new DomainError(code),
    );

    await expect(
      takeOverGroupAction({ conversationId: "conv-1" }),
    ).resolves.toEqual({ ok: false, error });
  });
});
