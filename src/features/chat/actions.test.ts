import { chat } from "@/features/chat/index";
import { DomainError } from "@/lib/domain-error";
import { requireAuth } from "@/lib/auth-guards";
import {
  createGroupChat,
  listGroupCandidates,
} from "@/use-cases/chat/create-group-chat";
import { searchPeople } from "@/use-cases/chat/start-direct-chat";
import {
  createGroupChatAction,
  editMessageAction,
  listGroupCandidatesAction,
  searchPeopleAction,
  sendMessageAction,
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
jest.mock("@/features/chat/index", () => ({
  ...jest.requireActual("@/features/chat/schemas"),
  chat: {
    toggleReaction: jest.fn(async () => []),
    sendMessage: jest.fn(async () => ({ id: "m1" })),
    editMessage: jest.fn(async () => ({ id: "m1" })),
  },
}));

const toggleReaction = chat.toggleReaction as jest.Mock;
const sendMessage = chat.sendMessage as jest.Mock;
const editMessage = chat.editMessage as jest.Mock;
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
  it("refuses a message of only spaces before it reaches the facade", async () => {
    await expect(
      sendMessageAction({ conversationId: "c1", text: "   ", clientId: "k1" }),
    ).resolves.toEqual({ ok: false, error: "generic" });
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("hands the facade the trimmed text", async () => {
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
    candidates.mockResolvedValue([
      {
        userId: "user-anna",
        name: "Anna",
        email: "anna@example.org",
        roles: ["pilot", "admin"],
      },
    ]);

    const result = await listGroupCandidatesAction({ chapterId: "c1" });

    expect(result).toEqual({
      ok: true,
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
    candidates.mockResolvedValue([]);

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
