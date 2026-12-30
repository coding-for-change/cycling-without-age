import { chat } from "@/features/chat";
import { profile } from "@/features/profile";
import {
  CHAT_PEOPLE_LIMIT,
  peopleInMessages,
  resolveChatPeople,
} from "@/use-cases/chat/chat-people";
import type { ChatMessageView } from "@/features/chat";

jest.mock("@/features/chat", () => ({
  chat: {
    isMember: jest.fn(async () => true),
    knownPeopleAmong: jest.fn(async (_id: string, ids: string[]) => ids),
  },
}));
jest.mock("@/features/profile", () => ({
  profile: {
    getProfiles: jest.fn(async (ids: string[]) =>
      ids.map((id) => ({ id, name: `Name ${id}`, email: `${id}@example.org` })),
    ),
  },
}));
jest.mock("@/lib/avatar", () => ({
  avatarSeed: (email: string) => email,
  avatarSvg: () => "<svg />",
}));
jest.mock("@/use-cases/chat/chat-inbox", () => ({
  visiblePhotoUrls: jest.fn(async () => new Map([["user-b", "/photo/b"]])),
}));

const viewer = {
  user: { id: "user-me" },
  access: { role: null, countryAdminOf: [], memberships: [] },
} as unknown as Parameters<typeof resolveChatPeople>[1];

beforeEach(() => jest.clearAllMocks());

describe("peopleInMessages", () => {
  it("collects senders and reply authors once", () => {
    const messages = [
      { senderId: "user-a", replyTo: { senderId: "user-b" } },
      { senderId: "user-a", replyTo: null },
      { senderId: null, replyTo: { senderId: null } },
    ] as unknown as ChatMessageView[];

    expect(peopleInMessages(messages)).toEqual(["user-a", "user-b"]);
  });
});

describe("resolveChatPeople", () => {
  it("names only people the conversation knows", async () => {
    (chat.knownPeopleAmong as jest.Mock).mockResolvedValueOnce(["user-b"]);

    const people = await resolveChatPeople("conv-1", viewer, [
      "user-b",
      "user-stranger",
    ]);

    expect(chat.knownPeopleAmong).toHaveBeenCalledWith("conv-1", [
      "user-b",
      "user-stranger",
    ]);
    expect(people).toEqual([
      {
        userId: "user-b",
        name: "Name user-b",
        avatarSvg: "<svg />",
        photoUrl: "/photo/b",
      },
    ]);
  });

  it("tells someone outside the conversation nothing", async () => {
    (chat.isMember as jest.Mock).mockResolvedValueOnce(false);

    await expect(
      resolveChatPeople("conv-1", viewer, ["user-b"]),
    ).resolves.toBeNull();
    expect(chat.knownPeopleAmong).not.toHaveBeenCalled();
    expect(profile.getProfiles).not.toHaveBeenCalled();
  });

  it("looks up at most one batch at a time", async () => {
    const many = Array.from({ length: 150 }, (_, i) => `user-${i}`);

    await resolveChatPeople("conv-1", viewer, many);

    expect((chat.knownPeopleAmong as jest.Mock).mock.calls[0][1]).toHaveLength(
      CHAT_PEOPLE_LIMIT,
    );
  });
});
