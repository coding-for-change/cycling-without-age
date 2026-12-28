import { chat } from "@/features/chat";
import { profile } from "@/features/profile";
import { getConversationView } from "@/use-cases/chat/conversation-view";

jest.mock("@/features/blocks", () => ({
  blocks: { blockedEitherWay: async () => new Set() },
}));
jest.mock("@/features/chat", () => ({
  chat: {
    getConversation: jest.fn(),
    listMembers: jest.fn(),
    listMessages: jest.fn(async () => []),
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
});
