import { chat } from "@/features/chat";
import { profile } from "@/features/profile";
import {
  getConversationView,
  listMoreMembers,
} from "@/use-cases/chat/conversation-view";
import { mayRunGroups } from "@/use-cases/chat/group-scope";

jest.mock("@/features/chat", () => ({
  chat: {
    getConversation: jest.fn(),
    listMembers: jest.fn(),
    listMessages: jest.fn(async () => []),
    knownPeopleAmong: jest.fn(async (_id: string, ids: string[]) => ids),
  },
}));
jest.mock("@/features/profile", () => ({
  profile: { getProfiles: jest.fn() },
}));
jest.mock("@/lib/realtime", () => ({
  presence: { isOnline: jest.fn(async () => new Set(["user-anna"])) },
}));
jest.mock("@/lib/avatar", () => ({
  avatarSeed: (email: string) => email,
  avatarSvg: () => "<svg />",
}));
jest.mock("@/use-cases/ride-chat", () => ({ eventOfChat: jest.fn() }));
jest.mock("@/use-cases/chat/chat-inbox", () => ({
  displayOf: jest.fn(() => ({ title: "Saturday crew" })),
  visiblePhotoUrls: jest.fn(async () => new Map()),
}));

jest.mock("@/use-cases/chat/group-scope", () => ({
  chaptersOfGroup: (group: { chapterId: string | null }) =>
    group.chapterId ? [group.chapterId] : [],
  mayRunGroups: jest.fn(async () => new Set()),
  administersAny: jest.fn(async () => false),
}));

const viewer = {
  user: { id: "user-bo" },
  access: { role: null, countryAdminOf: [], memberships: [] },
} as unknown as Parameters<typeof getConversationView>[1];

beforeEach(() => {
  jest.clearAllMocks();
  (chat.getConversation as jest.Mock).mockResolvedValue({
    id: "conv-1",
    origin: "manual",
  });
  (chat.listMembers as jest.Mock).mockResolvedValue([
    {
      userId: "user-anna",
      role: "owner",
      lastReadSeq: 4,
      joinedAt: "2026-12-01T10:00:00.000Z",
      viaRole: true,
      mutedUntil: "9999-12-31T00:00:00.000Z",
    },
  ]);
  (profile.getProfiles as jest.Mock).mockResolvedValue([
    { id: "user-anna", name: "Anna", email: "anna@example.org" },
  ]);
});

describe("getConversationView", () => {
  it("shows members with name, avatar and presence", async () => {
    const view = await getConversationView("conv-1", viewer);

    expect(view?.members).toEqual([
      {
        userId: "user-anna",
        role: "owner",
        lastReadSeq: 4,
        joinedAt: "2026-12-01T10:00:00.000Z",
        viaRole: true,
        name: "Anna",
        avatarSvg: "<svg />",
        photoUrl: null,
        online: true,
        canManage: false,
      },
    ]);
  });

  it("never tells the others who muted the conversation, or until when", async () => {
    const view = await getConversationView("conv-1", viewer);

    expect(JSON.stringify(view)).not.toContain("mutedUntil");
    expect(JSON.stringify(view)).not.toContain("9999-12-31");
  });

  it("shows nothing to someone outside the conversation", async () => {
    (chat.getConversation as jest.Mock).mockResolvedValue(null);

    await expect(getConversationView("conv-1", viewer)).resolves.toBeNull();
  });

  describe("in a group larger than the members shown", () => {
    const member = (index: number, role: "owner" | "member" = "member") => ({
      userId: `user-${index}`,
      role,
      lastReadSeq: 0,
      joinedAt: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
      viaRole: true,
      mutedUntil: null,
    });
    const large = Array.from({ length: 250 }, (_, index) =>
      index === 0 ? member(0, "owner") : member(index),
    );
    large[230] = member(230, "owner");

    beforeEach(() => {
      (chat.getConversation as jest.Mock).mockResolvedValue({
        id: "conv-1",
        kind: "group",
        origin: "manual",
        chapterId: "chapter-1",
        me: { role: "owner" },
      });
      (chat.listMembers as jest.Mock).mockResolvedValue(large);
      (profile.getProfiles as jest.Mock).mockImplementation(
        async (ids: string[]) =>
          ids.map((id) => ({ id, name: id, email: `${id}@example.org` })),
      );
      (mayRunGroups as jest.Mock).mockResolvedValue(
        new Set(["user-0", "user-230", "user-240"]),
      );
    });

    it("always shows every manager, however late they joined", async () => {
      const view = await getConversationView("conv-1", {
        ...viewer,
        user: { id: "user-0" },
      } as typeof viewer);

      expect(view?.members).toHaveLength(200);
      expect(
        view?.members
          .filter((shown) => shown.role === "owner")
          .map((shown) => shown.userId),
      ).toEqual(["user-0", "user-230"]);
    });

    it("lists everyone a manager could promote, however late they joined", async () => {
      const view = await getConversationView("conv-1", {
        ...viewer,
        user: { id: "user-0" },
      } as typeof viewer);

      const late = view?.members.find((shown) => shown.userId === "user-240");
      expect(late).toMatchObject({ role: "member", canManage: true });
      expect(view?.members.map((shown) => shown.userId).slice(0, 3)).toEqual([
        "user-0",
        "user-230",
        "user-240",
      ]);
    });

    it("hands a manager every member id and every possible successor", async () => {
      const view = await getConversationView("conv-1", {
        ...viewer,
        user: { id: "user-0" },
      } as typeof viewer);

      expect(view?.memberIds).toHaveLength(250);
      expect(view?.memberIds).toContain("user-249");
      expect(mayRunGroups).toHaveBeenCalledWith(
        ["chapter-1"],
        large.map((row) => row.userId),
      );
      expect(view?.successors).toEqual([
        { userId: "user-230", name: "user-230" },
        { userId: "user-240", name: "user-240" },
      ]);
    });

    it("continues the name order on the next page", async () => {
      const manager = { ...viewer, user: { id: "user-0" } } as typeof viewer;
      const first = await getConversationView("conv-1", manager);
      const next = await listMoreMembers("conv-1", manager, 200);

      expect(next?.total).toBe(250);
      expect(next?.members).toHaveLength(50);
      const ids = [...(first?.members ?? []), ...(next?.members ?? [])].map(
        (shown) => shown.userId,
      );
      expect(new Set(ids).size).toBe(250);
      const names = (next?.members ?? []).map((shown) => shown.name);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
      expect(
        (first?.members ?? [])
          .filter((shown) => shown.role === "member" && !shown.canManage)
          .every((shown) => shown.name.localeCompare(names[0]) < 0),
      ).toBe(true);
    });

    it("loads nothing for someone outside the group", async () => {
      (chat.getConversation as jest.Mock).mockResolvedValue(null);

      await expect(listMoreMembers("conv-1", viewer, 200)).resolves.toBeNull();
      expect(chat.listMembers).not.toHaveBeenCalled();
    });

    it("names a sender who is not among the members shown", async () => {
      (chat.listMessages as jest.Mock).mockResolvedValueOnce([
        { senderId: "user-99", replyTo: { senderId: "user-98" } },
        { senderId: "user-1", replyTo: null },
      ]);

      const view = await getConversationView("conv-1", {
        ...viewer,
        user: { id: "user-0" },
      } as typeof viewer);

      const shown = new Set(view?.members.map((member) => member.userId));
      expect(shown.has("user-99")).toBe(false);
      expect(view?.people.map((person) => person.userId).sort()).toEqual([
        "user-98",
        "user-99",
      ]);
      expect(view?.people[0]).toMatchObject({ name: expect.any(String) });
    });

    it("hands over the read state of every member, not only those shown", async () => {
      const view = await getConversationView("conv-1", {
        ...viewer,
        user: { id: "user-0" },
      } as typeof viewer);

      expect(Object.keys(view?.reads ?? {})).toHaveLength(250);
      expect(view?.reads["user-249"]).toBe(0);
    });

    it("tells a plain member neither the full list nor the successors", async () => {
      (chat.getConversation as jest.Mock).mockResolvedValue({
        id: "conv-1",
        kind: "group",
        origin: "manual",
        chapterId: "chapter-1",
        me: { role: "member" },
      });

      const view = await getConversationView("conv-1", {
        ...viewer,
        user: { id: "user-5" },
      } as typeof viewer);

      expect(view?.memberIds).toEqual([]);
      expect(view?.successors).toEqual([]);
    });
  });
});
