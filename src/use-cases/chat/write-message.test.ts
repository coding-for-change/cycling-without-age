import { blocks } from "@/features/blocks";
import { chat } from "@/features/chat";
import {
  editMessage,
  markRead,
  sendMessage,
  setTyping,
  toggleReaction,
} from "@/use-cases/chat/write-message";

jest.mock("@/features/blocks", () => ({
  blocks: { isBlockedBetween: jest.fn() },
}));
jest.mock("@/features/chat", () => ({
  chat: {
    privatePeerOf: jest.fn(),
    getMessage: jest.fn(),
    sendMessage: jest.fn(),
    editMessage: jest.fn(),
    toggleReaction: jest.fn(),
    markRead: jest.fn(),
    setTyping: jest.fn(),
  },
}));

const isBlocked = blocks.isBlockedBetween as jest.Mock;
const privatePeerOf = chat.privatePeerOf as jest.Mock;

const writes = [
  [
    "sending",
    () =>
      sendMessage({
        conversationId: "chat-1",
        senderId: "me",
        text: "Hi",
        clientId: "c1",
      }),
    chat.sendMessage as jest.Mock,
  ],
  [
    "editing",
    () => editMessage({ messageId: "m1", userId: "me", text: "Hi" }),
    chat.editMessage as jest.Mock,
  ],
  [
    "reacting",
    () => toggleReaction({ messageId: "m1", userId: "me", emoji: "👍" }),
    chat.toggleReaction as jest.Mock,
  ],
] as const;

beforeEach(() => {
  jest.resetAllMocks();
  privatePeerOf.mockResolvedValue("anna");
  (chat.getMessage as jest.Mock).mockResolvedValue({
    conversationId: "chat-1",
  });
  isBlocked.mockResolvedValue(false);
});

describe.each(writes)("%s", (_label, write, passedOn) => {
  it("goes through in an open private chat", async () => {
    await write();
    expect(isBlocked).toHaveBeenCalledWith("me", "anna");
    expect(passedOn).toHaveBeenCalled();
  });

  it("is refused once either blocked the other", async () => {
    isBlocked.mockResolvedValue(true);
    await expect(write()).rejects.toMatchObject({ code: "unavailable" });
    expect(passedOn).not.toHaveBeenCalled();
  });

  it("stays possible in a group", async () => {
    privatePeerOf.mockResolvedValue(null);
    isBlocked.mockResolvedValue(true);
    await write();
    expect(passedOn).toHaveBeenCalled();
  });
});

describe("in a shut chat", () => {
  const typing = { conversationId: "chat-1", userId: "me", typing: true };
  const read = { conversationId: "chat-1", userId: "me", seq: 4 };

  it("keeps the reader's place without showing it to the other", async () => {
    await markRead(read);
    expect(chat.markRead).toHaveBeenLastCalledWith(read, { announce: true });

    isBlocked.mockResolvedValue(true);
    await markRead(read);
    expect(chat.markRead).toHaveBeenLastCalledWith(read, { announce: false });
  });

  it("passes on no typing, and does not say so", async () => {
    isBlocked.mockResolvedValue(true);
    await expect(setTyping(typing)).resolves.toBeUndefined();
    expect(chat.setTyping).not.toHaveBeenCalled();
  });
});
