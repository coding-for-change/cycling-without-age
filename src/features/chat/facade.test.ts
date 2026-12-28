import { prisma } from "@/lib/prisma";
import { publish, publishToUsers } from "@/lib/realtime";
import { chat, MAX_MESSAGE_CHARS } from "@/features/chat";
import {
  encryptText,
  generateDek,
  unwrapDek,
  wrapDek,
} from "@/lib/crypto/chat-cipher";

jest.mock("@/lib/prisma", () => {
  const client: Record<string, unknown> = {
    conversation: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
    conversationMember: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
      updateMany: jest.fn(),
    },
    chatMessage: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
    chatReaction: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      deleteMany: jest.fn(),
    },
    conversationOptOut: {
      createMany: jest.fn(),
      count: jest.fn(async () => 0),
      deleteMany: jest.fn(),
      findMany: jest.fn(async () => []),
    },
    event: { create: jest.fn(async () => ({ id: "event-1" })) },
    $queryRaw: jest.fn(async () => []),
  };
  client.$transaction = jest.fn((run: (tx: unknown) => unknown) => run(client));
  return { prisma: client };
});
jest.mock("@/lib/events/queues", () => ({
  QUEUE: {
    events: "events",
    handlers: "handlers",
    email: "email",
    push: "push",
  },
  queue: () => ({ add: jest.fn(async () => ({})) }),
}));
jest.mock("@/lib/realtime", () => ({
  publish: jest.fn(async () => {}),
  publishToUsers: jest.fn(async () => {}),
  userChannel: (id: string) => `user:${id}`,
  conversationChannel: (id: string) => `conv:${id}`,
}));

process.env.CHAT_MASTER_KEY = Buffer.alloc(32, 7).toString("base64");

const db = prisma as unknown as {
  conversation: {
    findUnique: jest.Mock;
    findMany: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    deleteMany: jest.Mock;
  };
  conversationMember: {
    findUnique: jest.Mock;
    findMany: jest.Mock;
    update: jest.Mock;
    deleteMany: jest.Mock;
    createMany: jest.Mock;
    updateMany: jest.Mock;
  };
  chatMessage: {
    findUnique: jest.Mock;
    findMany: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    deleteMany: jest.Mock;
  };
  chatReaction: {
    findUnique: jest.Mock;
    findMany: jest.Mock;
    create: jest.Mock;
    deleteMany: jest.Mock;
  };
  conversationOptOut: {
    createMany: jest.Mock;
    count: jest.Mock;
    deleteMany: jest.Mock;
    findMany: jest.Mock;
  };
  event: { create: jest.Mock };
  $queryRaw: jest.Mock;
};

const CONVERSATION = "conversation-saturday";
const CHAPTER = "chapter-muenchen";
const ME = "user-anke";
const OTHER = "user-pernille";
const MESSAGE = "message-1";

const envelope = wrapDek(generateDek());
const dek = unwrapDek(envelope.wrapped, envelope.keyVersion);

const conversation = (over: Record<string, unknown> = {}) => ({
  id: CONVERSATION,
  kind: "group",
  origin: "manual",
  title: "Saturday crew",
  chapterId: CHAPTER,
  createdByUserId: ME,
  directKey: null,
  dek: envelope.wrapped,
  keyVersion: envelope.keyVersion,
  announcementOnly: false,
  lastSeq: 7,
  lastMessageId: null,
  lastMessageAt: null,
  frozenAt: null,
  followsRole: null,
  createdAt: new Date("2026-09-01T10:00:00.000Z"),
  updatedAt: new Date("2026-09-01T10:00:00.000Z"),
  ...over,
});

const membership = (over: Record<string, unknown> = {}) => ({
  conversationId: CONVERSATION,
  userId: ME,
  role: "member",
  joinedAt: new Date("2026-09-01T10:00:00.000Z"),
  lastReadSeq: 0,
  lastReadAt: null,
  mutedUntil: null,
  ...over,
});

const storedMessage = (over: Record<string, unknown> = {}) => ({
  id: MESSAGE,
  conversationId: CONVERSATION,
  seq: 3,
  senderId: ME,
  kind: "text",
  body: encryptText(dek, "See you Saturday", CONVERSATION),
  meta: null,
  replyToId: null,
  clientId: "client-1",
  editedAt: null,
  deletedAt: null,
  createdAt: new Date(),
  reactions: [],
  replyTo: null,
  ...over,
});

const send = (text = "See you Saturday") =>
  chat.sendMessage({
    conversationId: CONVERSATION,
    senderId: ME,
    text,
    clientId: "client-1",
  });

beforeEach(() => {
  jest.clearAllMocks();
  db.conversation.findUnique.mockResolvedValue(conversation());
  db.conversation.update.mockResolvedValue({ id: CONVERSATION });
  db.conversationMember.findUnique.mockResolvedValue(membership());
  db.conversationMember.findMany.mockResolvedValue([
    { userId: ME },
    { userId: OTHER },
  ]);
  db.conversationMember.deleteMany.mockResolvedValue({ count: 1 });
  db.chatMessage.findUnique.mockResolvedValue(null);
  db.chatMessage.create.mockImplementation(
    async ({ data }: { data: Record<string, unknown> }) => ({
      ...storedMessage(),
      ...data,
      meta: data.meta ?? null,
      replyToId: data.replyToId ?? null,
      clientId: data.clientId ?? null,
      createdAt: new Date("2026-09-17T12:00:00.000Z"),
    }),
  );
  db.chatMessage.update.mockImplementation(
    async ({ data }: { data: Record<string, unknown> }) => ({
      ...storedMessage(),
      ...data,
    }),
  );
});

describe("sending a message", () => {
  it("gives the message the next sequence number and stamps the conversation", async () => {
    const message = await send();

    expect(message.seq).toBe(8);
    expect(db.conversation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ lastSeq: 8, lastMessageId: MESSAGE }),
      }),
    );
    expect(db.event.create.mock.calls[0][0].data).toMatchObject({
      type: "chat.messageSent",
      chapterId: CHAPTER,
      actorUserId: ME,
      payload: expect.objectContaining({
        seq: 8,
        conversationId: CONVERSATION,
      }),
    });
  });

  it("stores the text encrypted and reads it back", async () => {
    const message = await send("See you Saturday");
    const stored = db.chatMessage.create.mock.calls[0][0].data.body as Buffer;

    expect(message.text).toBe("See you Saturday");
    expect(stored.toString("utf8")).not.toContain("Saturday");
  });

  it("refuses someone who is not a member", async () => {
    db.conversationMember.findUnique.mockResolvedValue(null);

    await expect(send()).rejects.toMatchObject({ code: "notMember" });
    expect(db.chatMessage.create).not.toHaveBeenCalled();
  });

  it("refuses a frozen conversation", async () => {
    db.conversation.findUnique.mockResolvedValue(
      conversation({ frozenAt: new Date() }),
    );

    await expect(send()).rejects.toMatchObject({ code: "frozen" });
    expect(db.chatMessage.create).not.toHaveBeenCalled();
  });

  it("refuses anyone but the owner while announcements are on", async () => {
    db.conversation.findUnique.mockResolvedValue(
      conversation({ announcementOnly: true }),
    );

    await expect(send()).rejects.toMatchObject({ code: "announcementOnly" });

    db.conversationMember.findUnique.mockResolvedValue(
      membership({ role: "owner" }),
    );
    await expect(send()).resolves.toMatchObject({ seq: 8 });
  });

  it("refuses a message longer than the limit", async () => {
    await expect(send("a".repeat(MAX_MESSAGE_CHARS + 1))).rejects.toMatchObject(
      { code: "tooLong" },
    );
    expect(db.chatMessage.create).not.toHaveBeenCalled();
  });

  it("answers a repeated client id with the row it already wrote", async () => {
    db.chatMessage.findUnique.mockResolvedValue(storedMessage());

    const message = await send();

    expect(message.id).toBe(MESSAGE);
    expect(message.text).toBe("See you Saturday");
    expect(db.chatMessage.create).not.toHaveBeenCalled();
    expect(db.event.create).not.toHaveBeenCalled();
  });
});

describe("editing a message", () => {
  it("refuses once the edit window has closed", async () => {
    db.chatMessage.findUnique.mockResolvedValue({
      ...storedMessage({ createdAt: new Date(Date.now() - 20 * 60_000) }),
      conversation: conversation(),
    });

    await expect(
      chat.editMessage({ messageId: MESSAGE, userId: ME, text: "Sunday" }),
    ).rejects.toMatchObject({ code: "editWindowClosed" });
    expect(db.chatMessage.update).not.toHaveBeenCalled();
  });

  it("refuses someone who did not write it", async () => {
    db.chatMessage.findUnique.mockResolvedValue({
      ...storedMessage(),
      conversation: conversation(),
    });

    await expect(
      chat.editMessage({ messageId: MESSAGE, userId: OTHER, text: "Sunday" }),
    ).rejects.toMatchObject({ code: "notSender" });
  });

  it("rewrites the body and answers with the new text", async () => {
    db.chatMessage.findUnique.mockResolvedValue({
      ...storedMessage(),
      conversation: conversation(),
    });

    const message = await chat.editMessage({
      messageId: MESSAGE,
      userId: ME,
      text: "Sunday instead",
    });

    expect(message.text).toBe("Sunday instead");
    expect(message.editedAt).not.toBeNull();
  });
});

describe("leaving", () => {
  it("refuses to leave a direct chat", async () => {
    db.conversation.findUnique.mockResolvedValue(
      conversation({ kind: "direct" }),
    );

    await expect(
      chat.leaveGroup({ conversationId: CONVERSATION, userId: ME }),
    ).rejects.toMatchObject({ code: "cannotLeaveDirect" });
    expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses to leave a ride chat, which follows its ride's roster", async () => {
    db.conversation.findUnique.mockResolvedValue(
      conversation({ origin: "ride" }),
    );

    await expect(
      chat.leaveGroup({ conversationId: CONVERSATION, userId: ME }),
    ).rejects.toMatchObject({ code: "cannotLeaveRide" });
    expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
  });

  it("deletes the group when its last member leaves, and tells their devices", async () => {
    db.conversationMember.findMany.mockResolvedValue([]);
    db.conversation.deleteMany.mockResolvedValue({ count: 1 });

    await chat.leaveGroup({ conversationId: CONVERSATION, userId: ME });

    expect(db.conversation.deleteMany).toHaveBeenCalledWith({
      where: { id: CONVERSATION },
    });
    expect(db.chatMessage.create).not.toHaveBeenCalled();
    expect(publishToUsers).toHaveBeenCalledWith([ME], {
      type: "member.left",
      conversationId: CONVERSATION,
      userId: ME,
    });
  });

  it("writes a system line through the same sequence", async () => {
    await chat.leaveGroup({ conversationId: CONVERSATION, userId: ME });

    expect(db.conversationMember.deleteMany).toHaveBeenCalled();
    expect(db.chatMessage.create.mock.calls[0][0].data).toMatchObject({
      kind: "system",
      seq: 8,
      senderId: null,
      meta: { type: "left", actorUserId: ME },
    });
  });

  it("tells the one who left too, so their other devices drop the chat", async () => {
    db.conversationMember.findMany.mockResolvedValue([{ userId: OTHER }]);

    await chat.leaveGroup({ conversationId: CONVERSATION, userId: ME });

    expect(publishToUsers).toHaveBeenCalledWith(
      expect.arrayContaining([ME]),
      expect.objectContaining({ type: "member.left", userId: ME }),
    );
  });

  it("remembers who left a role group, so the role does not bring them back", async () => {
    db.conversation.findUnique.mockResolvedValue(
      conversation({ followsRole: "pilot" }),
    );

    await chat.leaveGroup({ conversationId: CONVERSATION, userId: ME });

    expect(db.conversationOptOut.createMany).toHaveBeenCalledWith({
      data: [{ conversationId: CONVERSATION, userId: ME }],
      skipDuplicates: true,
    });
  });

  it("remembers who left a hand-picked group, should it follow a role later", async () => {
    await chat.leaveGroup({ conversationId: CONVERSATION, userId: ME });

    expect(db.conversationOptOut.createMany).toHaveBeenCalled();
  });

  it("keeps someone in a ride chat and remembers no opt-out for it", async () => {
    db.conversation.findUnique.mockResolvedValue(
      conversation({ origin: "ride", rideId: "ride-1" }),
    );

    await expect(
      chat.leaveGroup({ conversationId: CONVERSATION, userId: ME }),
    ).rejects.toMatchObject({ code: "cannotLeaveRide" });
    expect(db.conversationOptOut.createMany).not.toHaveBeenCalled();
  });
});

describe("followRoleChange", () => {
  const PILOT = "user-pilot";

  const follow = (roles: ("admin" | "pilot" | "passenger")[]) =>
    chat.followRoleChange({
      chapterId: CHAPTER,
      userId: PILOT,
      roles,
      name: "Pia",
    });

  beforeEach(() => {
    db.conversation.findMany.mockResolvedValue([
      { id: CONVERSATION, followsRole: "pilot" },
    ]);
    db.conversation.findUnique.mockResolvedValue(
      conversation({ followsRole: "pilot" }),
    );
    db.conversationMember.findUnique.mockResolvedValue(null);
  });

  it("takes in someone who gains the role and says so in the chat", async () => {
    await expect(follow(["pilot"])).resolves.toBe(true);

    expect(db.conversationMember.createMany).toHaveBeenCalledWith({
      data: [
        {
          conversationId: CONVERSATION,
          userId: PILOT,
          role: "member",
          viaRole: true,
        },
      ],
      skipDuplicates: true,
    });
    expect(db.chatMessage.create.mock.calls[0][0].data).toMatchObject({
      kind: "system",
      meta: { type: "joined", actorUserId: PILOT },
    });
  });

  it("does not bring back someone who left the group", async () => {
    db.conversationOptOut.count.mockResolvedValueOnce(1);

    await expect(follow(["pilot"])).resolves.toBe(false);
    expect(db.conversationMember.createMany).not.toHaveBeenCalled();
  });

  it("leaves someone alone who does not hold the role", async () => {
    await expect(follow(["passenger"])).resolves.toBe(false);
    expect(db.conversationMember.createMany).not.toHaveBeenCalled();
    expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
  });

  it("lets go of someone the role brought in once they lose it", async () => {
    db.conversationMember.findUnique.mockResolvedValue(
      membership({ userId: PILOT, viaRole: true }),
    );

    await expect(follow(["admin"])).resolves.toBe(true);
    expect(db.conversationMember.deleteMany).toHaveBeenCalledWith({
      where: { conversationId: CONVERSATION, userId: PILOT },
    });
    expect(db.chatMessage.create.mock.calls[0][0].data).toMatchObject({
      meta: { type: "departed", actorUserId: PILOT },
    });
  });

  it("keeps someone added by hand while they stay in the chapter", async () => {
    db.conversationMember.findUnique.mockResolvedValue(
      membership({ userId: PILOT, viaRole: false }),
    );

    await expect(follow(["passenger"])).resolves.toBe(false);
    expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
  });

  it("leaves someone added by hand to the chapter removal, which takes them out of every group", async () => {
    db.conversationMember.findUnique.mockResolvedValue(
      membership({ userId: PILOT, viaRole: false }),
    );

    await expect(follow([])).resolves.toBe(false);
    expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
  });

  it("always keeps the owner", async () => {
    db.conversationMember.findUnique.mockResolvedValue(
      membership({ userId: PILOT, role: "owner", viaRole: true }),
    );

    await expect(follow([])).resolves.toBe(false);
    expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
  });

  it("turns to announcements once the role outgrows a conversation", async () => {
    db.conversationMember.findMany.mockResolvedValue(
      Array.from({ length: 100 }, (_, index) => ({ userId: `user-${index}` })),
    );

    await follow(["pilot"]);

    expect(db.conversation.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { announcementOnly: true } }),
    );
  });
});

describe("announcement mode", () => {
  it("refuses to switch off above the threshold", async () => {
    db.conversation.findUnique.mockResolvedValue(
      conversation({ announcementOnly: true }),
    );
    db.conversationMember.findUnique.mockResolvedValue(
      membership({ role: "owner" }),
    );
    db.conversationMember.findMany.mockResolvedValue(
      Array.from({ length: 101 }, (_, index) => ({ userId: `user-${index}` })),
    );

    await expect(
      chat.setAnnouncementOnly({
        conversationId: CONVERSATION,
        userId: ME,
        on: false,
      }),
    ).rejects.toMatchObject({ code: "aboveThreshold" });
    expect(db.conversation.update).not.toHaveBeenCalled();
  });

  it("refuses anyone but the owner", async () => {
    await expect(
      chat.setAnnouncementOnly({
        conversationId: CONVERSATION,
        userId: ME,
        on: true,
      }),
    ).rejects.toMatchObject({ code: "notOwner" });
  });

  it("leaves a ride chat to its ride, even for one of its owners", async () => {
    db.conversation.findUnique.mockResolvedValue(
      conversation({ origin: "ride" }),
    );
    db.conversationMember.findUnique.mockResolvedValue(
      membership({ role: "owner" }),
    );

    await expect(
      chat.setAnnouncementOnly({
        conversationId: CONVERSATION,
        userId: ME,
        on: true,
      }),
    ).rejects.toMatchObject({ code: "notOwner" });
    expect(db.conversation.update).not.toHaveBeenCalled();
  });

  it("writes no second line when the switch is already where it was asked to be", async () => {
    db.conversation.findUnique.mockResolvedValue(
      conversation({ announcementOnly: true }),
    );
    db.conversationMember.findUnique.mockResolvedValue(
      membership({ role: "owner" }),
    );

    await chat.setAnnouncementOnly({
      conversationId: CONVERSATION,
      userId: ME,
      on: true,
    });

    expect(db.conversation.update).not.toHaveBeenCalled();
    expect(db.chatMessage.create).not.toHaveBeenCalled();
    expect(publishToUsers).not.toHaveBeenCalled();
  });
});

describe("createGroup", () => {
  const create = (memberUserIds: string[], announcementOnly?: boolean) =>
    chat.createGroup({
      title: "Saturday crew",
      chapterId: CHAPTER,
      createdByUserId: ME,
      memberUserIds,
      announcementOnly,
    });
  const created = () => db.conversation.create.mock.calls[0][0].data;

  beforeEach(() => {
    db.conversation.create.mockResolvedValue({ id: CONVERSATION });
    db.conversationMember.findUnique.mockResolvedValue(
      membership({
        role: "owner",
        conversation: {
          ...conversation(),
          _count: { members: 2 },
          members: [{ userId: ME }, { userId: OTHER }],
        },
      }),
    );
  });

  it("makes the creator its manager and everyone else a member", async () => {
    await expect(create([OTHER])).resolves.toMatchObject({
      id: CONVERSATION,
      me: { role: "owner" },
    });

    expect(created()).toMatchObject({
      kind: "group",
      title: "Saturday crew",
      chapterId: CHAPTER,
      createdByUserId: ME,
      announcementOnly: false,
      members: {
        create: [
          { userId: ME, role: "owner" },
          { userId: OTHER, role: "member" },
        ],
      },
    });
    expect(publishToUsers).toHaveBeenCalledWith([ME, OTHER], {
      type: "conversation.created",
      conversationId: CONVERSATION,
    });
  });

  it("takes no flagged word as a title", async () => {
    await expect(
      chat.createGroup({
        title: "All cunts",
        chapterId: CHAPTER,
        createdByUserId: ME,
        memberUserIds: [OTHER],
      }),
    ).rejects.toThrow("flaggedWord");
    await expect(
      chat.renameGroup({
        conversationId: CONVERSATION,
        userId: ME,
        title: "All cunts",
      }),
    ).rejects.toThrow("flaggedWord");
    expect(db.conversation.create).not.toHaveBeenCalled();
  });

  it("lets the creator choose to be the only one who writes", async () => {
    await create([OTHER], true);

    expect(created().announcementOnly).toBe(true);
  });

  it("keeps a group of exactly 100 open for everyone to write", async () => {
    await create(Array.from({ length: 99 }, (_, i) => `user-${i}`));

    expect(created().announcementOnly).toBe(false);
  });

  it("turns a group of more than 100 into announcements, whatever was chosen", async () => {
    await create(
      Array.from({ length: 100 }, (_, i) => `user-${i}`),
      false,
    );

    expect(created().announcementOnly).toBe(true);
  });

  it("refuses the creator among the members", async () => {
    await expect(create([ME, OTHER])).rejects.toThrow();
    expect(db.conversation.create).not.toHaveBeenCalled();
  });
});

describe("privatePeerOf", () => {
  const PEER = "user-peer";
  const peerIn = (origin: string, ...userIds: string[]) => {
    db.conversation.findUnique.mockResolvedValue({
      origin,
      members: userIds.map((userId) => ({ userId })),
    });
    return chat.privatePeerOf(CONVERSATION, ME);
  };

  it("is the other of two, also in a group made of just them", async () => {
    expect(await peerIn("manual", ME, PEER)).toBe(PEER);
  });

  it("is nobody in a bigger group, a ride's chat or once the other is gone", async () => {
    expect(await peerIn("manual", ME, PEER, "user-third")).toBeNull();
    expect(await peerIn("ride", ME, PEER)).toBeNull();
    expect(await peerIn("manual", ME)).toBeNull();
  });

  it("is nobody for someone who is not in the chat", async () => {
    expect(await peerIn("manual", PEER, "user-third")).toBeNull();
  });
});

describe("a flagged word in a message", () => {
  const send = (text: string) =>
    chat.sendMessage({
      conversationId: CONVERSATION,
      senderId: ME,
      text,
      clientId: "client-flag",
    });

  it("marks the message for everyone who reads it", async () => {
    db.chatMessage.findUnique.mockResolvedValue(null);
    expect((await send("You cunt")).flagged).toBe(true);
    expect((await send("You count")).flagged).toBe(false);
  });
});

describe("reaching past a conversation", () => {
  const foreign = (over: Record<string, unknown> = {}) => ({
    ...storedMessage({ conversationId: "conversation-elsewhere", ...over }),
    conversation: conversation({ id: "conversation-elsewhere" }),
  });

  it("drops a reply that points at another conversation", async () => {
    db.chatMessage.findUnique.mockImplementation(
      async ({ where }: { where: Record<string, unknown> }) =>
        where.id ? foreign({ id: "message-elsewhere" }) : null,
    );

    await chat.sendMessage({
      conversationId: CONVERSATION,
      senderId: ME,
      text: "See you Saturday",
      clientId: "client-2",
      replyToId: "message-elsewhere",
    });

    expect(db.chatMessage.create.mock.calls[0][0].data.replyToId).toBeNull();
  });

  it("refuses to edit a message of a conversation the editor is not in", async () => {
    db.chatMessage.findUnique.mockResolvedValue(foreign());
    db.conversationMember.findUnique.mockResolvedValue(null);

    await expect(
      chat.editMessage({ messageId: MESSAGE, userId: ME, text: "Sunday" }),
    ).rejects.toMatchObject({ code: "notMember" });
    expect(db.chatMessage.update).not.toHaveBeenCalled();
  });

  it("refuses to delete someone else's message", async () => {
    db.chatMessage.findUnique.mockResolvedValue({
      ...storedMessage(),
      conversation: conversation(),
    });

    await expect(
      chat.deleteMessage({ messageId: MESSAGE, userId: OTHER }),
    ).rejects.toMatchObject({ code: "notSender" });
    expect(db.chatMessage.update).not.toHaveBeenCalled();
  });

  it("lets a moderator remove a message of a conversation they are not in", async () => {
    db.chatMessage.findUnique.mockResolvedValue({
      ...foreign(),
      deletedAt: null,
    });
    db.chatMessage.update.mockResolvedValue({
      ...foreign(),
      deletedAt: new Date(),
    });
    db.conversationMember.findUnique.mockResolvedValue(null);

    await chat.removeMessageAsModerator(MESSAGE);

    expect(db.chatMessage.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: MESSAGE },
        data: { body: Buffer.alloc(0), deletedAt: expect.any(Date) },
      }),
    );
  });

  it("says so when the message is already deleted or gone", async () => {
    db.chatMessage.findUnique.mockResolvedValue({
      ...foreign(),
      deletedAt: new Date(),
    });
    await expect(chat.removeMessageAsModerator(MESSAGE)).rejects.toMatchObject({
      code: "contentGone",
    });

    db.chatMessage.findUnique.mockResolvedValue(null);
    await expect(chat.removeMessageAsModerator(MESSAGE)).rejects.toMatchObject({
      code: "contentGone",
    });
    expect(db.chatMessage.update).not.toHaveBeenCalled();
  });

  it("refuses to react to a message of a conversation one is not in", async () => {
    db.chatMessage.findUnique.mockResolvedValue(foreign());
    db.conversationMember.findUnique.mockResolvedValue(null);

    await expect(
      chat.toggleReaction({ messageId: MESSAGE, userId: ME, emoji: "👍" }),
    ).rejects.toMatchObject({ code: "notMember" });
    expect(db.chatReaction.create).not.toHaveBeenCalled();
  });

  it("refuses to read the messages of a conversation one is not in", async () => {
    db.conversationMember.findUnique.mockResolvedValue(null);

    await expect(chat.listMessages(CONVERSATION, ME)).rejects.toMatchObject({
      code: "notMember",
    });
    expect(db.chatMessage.findMany).not.toHaveBeenCalled();
  });

  it("refuses to mark a foreign conversation read", async () => {
    db.conversationMember.findUnique.mockResolvedValue(null);

    await expect(
      chat.markRead({ conversationId: CONVERSATION, userId: ME, seq: 3 }),
    ).rejects.toMatchObject({ code: "notMember" });
    expect(db.conversationMember.update).not.toHaveBeenCalled();
  });

  it("never reads further than the conversation has gone", async () => {
    const { lastReadSeq } = await chat.markRead({
      conversationId: CONVERSATION,
      userId: ME,
      seq: 9_000,
    });

    expect(lastReadSeq).toBe(7);
  });

  it("refuses to mute or leave a foreign conversation", async () => {
    db.conversationMember.findUnique.mockResolvedValue(null);

    await expect(
      chat.setMute({ conversationId: CONVERSATION, userId: ME, until: null }),
    ).rejects.toMatchObject({ code: "notMember" });
    await expect(
      chat.leaveGroup({ conversationId: CONVERSATION, userId: ME }),
    ).rejects.toMatchObject({ code: "notMember" });
    expect(db.conversationMember.update).not.toHaveBeenCalled();
    expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
  });

  it("tells nobody outside the conversation that someone is typing", async () => {
    db.conversationMember.findUnique.mockResolvedValue(null);

    await expect(
      chat.setTyping({
        conversationId: CONVERSATION,
        userId: ME,
        typing: true,
      }),
    ).rejects.toMatchObject({ code: "notMember" });
    expect(publish).not.toHaveBeenCalled();
  });
});

describe("syncRideConversation", () => {
  const rideChat = (
    memberUserIds: string[],
    over: Partial<{
      ownerUserIds: string[];
      marksComingsAndGoings: boolean;
    }> = {},
  ) => ({
    chapterId: "chapter-1",
    title: "Sonnenhof",
    memberUserIds,
    ownerUserIds: [],
    marksComingsAndGoings: false,
    ...over,
  });
  const namesOf = jest.fn(
    async (userIds: string[]) =>
      new Map(userIds.map((userId) => [userId, `Name of ${userId}`])),
  );
  const ride = (
    memberUserIds: string[],
    over: Parameters<typeof rideChat>[1] = {},
  ) => ({
    rideId: "ride-1",
    load: jest.fn(async () => rideChat(memberUserIds, over)),
    namesOf,
  });
  const members = (...userIds: string[]) =>
    userIds.map((userId) => ({
      userId,
      role: userId.startsWith("admin") ? "owner" : "member",
    }));
  const existing = () =>
    db.conversation.findUnique.mockResolvedValueOnce({
      id: "conv-ride",
      frozenAt: null,
    });

  beforeEach(() => {
    db.conversation.findUnique.mockReset();
    db.conversation.findUnique.mockResolvedValue(
      conversation({ id: "conv-ride", origin: "ride", createdByUserId: null }),
    );
    db.conversationMember.findMany.mockReset();
    db.conversationMember.findMany.mockResolvedValue([]);
  });

  it("opens the ride's chat as an ownerless group of whoever is on it", async () => {
    db.conversation.findUnique.mockResolvedValueOnce(null);
    db.conversation.create.mockResolvedValue({
      id: "conv-ride",
      _count: { members: 2 },
      members: [],
    });
    db.conversationMember.findMany.mockResolvedValue(
      members("pilot-1", "carer-1"),
    );
    const input = ride(["pilot-1", "carer-1", "pilot-1"]);
    expect(await chat.syncRideConversation(input)).toBe("conv-ride");
    expect(input.load).toHaveBeenCalledWith(false);
    const { data } = db.conversation.create.mock.calls[0][0];
    expect(data).toEqual(
      expect.objectContaining({
        kind: "group",
        origin: "ride",
        rideId: "ride-1",
        chapterId: "chapter-1",
        title: "Sonnenhof",
        createdByUserId: null,
        announcementOnly: false,
        members: {
          create: [
            { userId: "pilot-1", role: "member" },
            { userId: "carer-1", role: "member" },
          ],
        },
      }),
    );
  });

  it("keeps the first a crowded ride names, up to a group's cap", async () => {
    db.conversation.findUnique.mockResolvedValueOnce(null);
    db.conversation.create.mockResolvedValue({
      id: "conv-ride",
      _count: { members: 1000 },
      members: [],
    });
    const everyone = Array.from({ length: 1005 }, (_, i) => `user-${i}`);
    db.conversationMember.findMany.mockResolvedValue(
      members(...everyone.slice(0, 1000)),
    );
    await chat.syncRideConversation(ride(everyone));
    const { data } = db.conversation.create.mock.calls[0][0];
    expect(data.members.create).toHaveLength(1000);
    expect(data.members.create.at(-1)).toEqual({
      userId: "user-999",
      role: "member",
    });
  });

  it("makes the owners it names owners, and announces once it outgrows a conversation", async () => {
    db.conversation.findUnique.mockResolvedValueOnce(null);
    db.conversation.create.mockResolvedValue({
      id: "conv-ride",
      _count: { members: 102 },
      members: [],
    });
    const families = Array.from({ length: 101 }, (_, i) => `carer-${i}`);
    db.conversationMember.findMany.mockResolvedValue(
      members("admin-1", ...families),
    );
    await chat.syncRideConversation(
      ride(["admin-1", ...families], { ownerUserIds: ["admin-1"] }),
    );
    const { data } = db.conversation.create.mock.calls[0][0];
    expect(data.announcementOnly).toBe(true);
    expect(data.members.create.slice(0, 2)).toEqual([
      { userId: "admin-1", role: "owner" },
      { userId: "carer-0", role: "member" },
    ]);
  });

  it("adds whoever joined the ride and removes whoever left", async () => {
    existing();
    db.conversationMember.findMany.mockResolvedValueOnce(
      members("pilot-1", "pilot-old"),
    );
    db.conversationMember.findMany.mockResolvedValue(
      members("pilot-1", "carer-1"),
    );
    await chat.syncRideConversation(ride(["pilot-1", "carer-1"]));
    expect(db.conversationMember.createMany).toHaveBeenCalledWith({
      data: [
        { conversationId: "conv-ride", userId: "carer-1", role: "member" },
      ],
      skipDuplicates: true,
    });
    expect(db.conversationMember.deleteMany).toHaveBeenCalledWith({
      where: { conversationId: "conv-ride", userId: { in: ["pilot-old"] } },
    });
    expect(db.chatMessage.create).not.toHaveBeenCalled();
    expect(namesOf).not.toHaveBeenCalled();
  });

  it("keeps the owners in step with the ones the ride names", async () => {
    existing();
    db.conversationMember.findMany.mockResolvedValueOnce([
      { userId: "admin-old", role: "owner" },
      { userId: "admin-1", role: "member" },
    ]);
    db.conversationMember.findMany.mockResolvedValue([
      { userId: "admin-old", role: "member" },
      { userId: "admin-1", role: "owner" },
    ]);
    await chat.syncRideConversation(
      ride(["admin-old", "admin-1"], { ownerUserIds: ["admin-1"] }),
    );
    expect(db.conversationMember.updateMany).toHaveBeenCalledWith({
      where: { conversationId: "conv-ride", userId: { in: ["admin-1"] } },
      data: { role: "owner" },
    });
    expect(db.conversationMember.updateMany).toHaveBeenCalledWith({
      where: { conversationId: "conv-ride", userId: { in: ["admin-old"] } },
      data: { role: "member" },
    });
  });

  it("names whoever joins or leaves a chat that marks it, sealed like a message", async () => {
    existing();
    db.conversationMember.findMany.mockResolvedValueOnce(
      members("admin-1", "carer-old"),
    );
    db.conversationMember.findMany.mockResolvedValue(
      members("admin-1", "carer-new"),
    );
    await chat.syncRideConversation(
      ride(["admin-1", "carer-new"], {
        ownerUserIds: ["admin-1"],
        marksComingsAndGoings: true,
      }),
    );
    expect(namesOf).toHaveBeenCalledWith(["carer-new", "carer-old"]);
    const lines = db.chatMessage.create.mock.calls.map(
      ([{ data }]) =>
        data as { seq: number; kind: string; meta: unknown; body: Buffer },
    );
    expect(lines.map(({ seq, kind, meta }) => ({ seq, kind, meta }))).toEqual([
      {
        seq: 8,
        kind: "system",
        meta: { type: "joined", actorUserId: "carer-new" },
      },
      {
        seq: 9,
        kind: "system",
        meta: { type: "departed", actorUserId: "carer-old" },
      },
    ]);
    expect(Buffer.from(lines[0].body).toString("utf8")).not.toContain(
      "Name of",
    );
    expect(publishToUsers).toHaveBeenCalledWith(["admin-1", "carer-new"], {
      type: "message.created",
      conversationId: "conv-ride",
      message: expect.objectContaining({
        kind: "system",
        text: "Name of carer-new",
        meta: { type: "joined", actorUserId: "carer-new" },
      }),
    });
  });

  // The roster is read before the lock, so a waiting sync holds no second
  // connection, and a write that changed something is checked again.
  it("reads the roster outside the lock and writes until it holds still", async () => {
    existing();
    db.conversationMember.findMany
      .mockResolvedValueOnce(members("pilot-1"))
      .mockResolvedValueOnce(members("pilot-1", "pilot-old"))
      .mockResolvedValue(members("pilot-1"));
    const input = {
      rideId: "ride-1",
      namesOf,
      load: jest
        .fn()
        .mockResolvedValue(rideChat(["pilot-1"]))
        .mockResolvedValueOnce(rideChat(["pilot-1", "pilot-old"])),
    };
    await chat.syncRideConversation(input);
    expect(input.load).toHaveBeenCalledTimes(3);
    expect(input.load).toHaveBeenCalledWith(true);
    const locked = db.$queryRaw.mock.calls.findIndex(
      ([sql]: [TemplateStringsArray]) => sql.join("?").includes("FOR UPDATE"),
    );
    expect(input.load.mock.invocationCallOrder[0]).toBeLessThan(
      db.$queryRaw.mock.invocationCallOrder[locked],
    );
    expect(db.conversationMember.createMany).toHaveBeenCalledWith({
      data: [
        { conversationId: "conv-ride", userId: "pilot-old", role: "member" },
      ],
      skipDuplicates: true,
    });
    expect(db.conversationMember.deleteMany).toHaveBeenCalledWith({
      where: { conversationId: "conv-ride", userId: { in: ["pilot-old"] } },
    });
  });

  // A pilot who signed up and stepped back at once: the sync that opens the
  // chat read the old roster, so it checks the chat against a fresh one.
  it("checks a chat it just opened against the roster", async () => {
    db.conversation.findUnique.mockResolvedValueOnce(null);
    db.conversation.create.mockResolvedValue({
      id: "conv-ride",
      _count: { members: 2 },
      members: [],
    });
    db.conversationMember.findMany
      .mockResolvedValueOnce(members("pilot-1", "admin-1"))
      .mockResolvedValue(members("admin-1"));
    const load = jest
      .fn()
      .mockResolvedValueOnce(
        rideChat(["pilot-1", "admin-1"], { ownerUserIds: ["admin-1"] }),
      )
      .mockResolvedValue(rideChat(["admin-1"], { ownerUserIds: ["admin-1"] }));
    await chat.syncRideConversation({ rideId: "ride-1", load, namesOf });
    expect(load.mock.calls).toEqual([[false], [true], [true]]);
    expect(db.conversationMember.deleteMany).toHaveBeenCalledWith({
      where: { conversationId: "conv-ride", userId: { in: ["pilot-1"] } },
    });
  });

  it("opens nothing for a ride with nobody on it", async () => {
    db.conversation.findUnique.mockResolvedValueOnce(null);
    expect(await chat.syncRideConversation(ride([]))).toBeNull();
    expect(db.conversation.create).not.toHaveBeenCalled();
  });

  it("leaves the members alone for a ride that is gone", async () => {
    existing();
    await chat.syncRideConversation({
      rideId: "ride-1",
      load: jest.fn(async () => null),
      namesOf,
    });
    expect(db.conversationMember.createMany).not.toHaveBeenCalled();
    expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
  });
});

describe("freezeRideConversation", () => {
  beforeEach(() => jest.clearAllMocks());

  it("freezes the ride's chat and tells its members", async () => {
    db.conversation.findUnique
      .mockResolvedValueOnce({ id: CONVERSATION, frozenAt: null })
      .mockResolvedValueOnce(conversation({ origin: "ride" }));
    db.conversation.update.mockResolvedValue({ id: CONVERSATION });
    db.conversationMember.findMany.mockResolvedValue([
      { userId: ME },
      { userId: OTHER },
    ]);
    expect(await chat.freezeRideConversation("ride-1")).toBe(CONVERSATION);
    expect(db.conversation.findUnique.mock.calls[0][0].where).toEqual({
      rideId: "ride-1",
    });
    expect(db.conversation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: CONVERSATION },
        data: { frozenAt: expect.any(Date) },
      }),
    );
    expect(publishToUsers).toHaveBeenCalledWith([ME, OTHER], {
      type: "conversation.updated",
      conversationId: CONVERSATION,
      patch: { frozenAt: expect.any(String) },
    });
  });

  it("leaves a ride without a chat, or one already frozen, alone", async () => {
    db.conversation.findUnique.mockResolvedValueOnce(null);
    expect(await chat.freezeRideConversation("ride-1")).toBeNull();
    db.conversation.findUnique.mockResolvedValueOnce({
      id: CONVERSATION,
      frozenAt: new Date(),
    });
    expect(await chat.freezeRideConversation("ride-1")).toBeNull();
    expect(db.conversation.update).not.toHaveBeenCalled();
  });
});

describe("continueConversation", () => {
  const frozen = () =>
    db.conversation.findUnique.mockResolvedValue(
      conversation({ origin: "ride", frozenAt: new Date() }),
    );

  it("lets anyone in a frozen chat pick it up again", async () => {
    frozen();
    await chat.continueConversation({
      conversationId: CONVERSATION,
      userId: ME,
    });
    expect(db.conversation.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { frozenAt: null } }),
    );
  });

  it("leaves a chat only its owners may reopen shut to everyone else", async () => {
    frozen();
    await expect(
      chat.continueConversation({
        conversationId: CONVERSATION,
        userId: ME,
        ownersOnly: true,
      }),
    ).rejects.toMatchObject({ code: "notOwner" });
    expect(db.conversation.update).not.toHaveBeenCalled();
  });

  it("lets an owner reopen it", async () => {
    frozen();
    db.conversationMember.findUnique.mockResolvedValue(
      membership({ role: "owner" }),
    );
    await chat.continueConversation({
      conversationId: CONVERSATION,
      userId: ME,
      ownersOnly: true,
    });
    expect(db.conversation.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { frozenAt: null } }),
    );
  });
});

describe("managing a group", () => {
  const owner = () =>
    db.conversationMember.findUnique.mockResolvedValue(
      membership({ role: "owner" }),
    );

  describe("renameGroup", () => {
    it("renames the group and says so in it", async () => {
      owner();

      await expect(
        chat.renameGroup({
          conversationId: CONVERSATION,
          userId: ME,
          title: "  Sunday \n crew ",
        }),
      ).resolves.toEqual({ title: "Sunday crew" });

      expect(db.conversation.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { title: "Sunday crew" } }),
      );
      expect(db.chatMessage.create.mock.calls[0][0].data).toMatchObject({
        kind: "system",
        meta: { type: "renamed", actorUserId: ME },
      });
      expect(publishToUsers).toHaveBeenCalledWith(
        [ME, OTHER],
        expect.objectContaining({
          type: "conversation.updated",
          patch: { title: "Sunday crew" },
        }),
      );
    });

    it("writes nothing when the name stays the same", async () => {
      owner();

      await chat.renameGroup({
        conversationId: CONVERSATION,
        userId: ME,
        title: "Saturday crew",
      });

      expect(db.conversation.update).not.toHaveBeenCalled();
      expect(db.chatMessage.create).not.toHaveBeenCalled();
    });

    it("refuses a member who did not start the group", async () => {
      await expect(
        chat.renameGroup({
          conversationId: CONVERSATION,
          userId: ME,
          title: "Mine now",
        }),
      ).rejects.toMatchObject({ code: "notOwner" });
      expect(db.conversation.update).not.toHaveBeenCalled();
    });

    it("refuses someone outside the group", async () => {
      db.conversationMember.findUnique.mockResolvedValue(null);

      await expect(
        chat.renameGroup({
          conversationId: CONVERSATION,
          userId: ME,
          title: "Mine now",
        }),
      ).rejects.toMatchObject({ code: "notMember" });
    });

    it("leaves a ride chat to its ride", async () => {
      owner();
      db.conversation.findUnique.mockResolvedValue(
        conversation({ origin: "ride" }),
      );

      await expect(
        chat.renameGroup({
          conversationId: CONVERSATION,
          userId: ME,
          title: "Mine now",
        }),
      ).rejects.toMatchObject({ code: "notOwner" });
    });

    it("refuses a direct chat", async () => {
      owner();
      db.conversation.findUnique.mockResolvedValue(
        conversation({ kind: "direct" }),
      );

      await expect(
        chat.renameGroup({
          conversationId: CONVERSATION,
          userId: ME,
          title: "Mine now",
        }),
      ).rejects.toMatchObject({ code: "notOwner" });
    });

    it("refuses an empty name", async () => {
      owner();

      await expect(
        chat.renameGroup({
          conversationId: CONVERSATION,
          userId: ME,
          title: "   ",
        }),
      ).rejects.toThrow();
      expect(db.conversation.update).not.toHaveBeenCalled();
    });
  });

  describe("addMembers", () => {
    const NEW = "user-neu";

    it("lets a holder of the group's role back in as one the role brought", async () => {
      owner();
      db.conversation.findUnique.mockResolvedValue(
        conversation({ followsRole: "pilot" }),
      );

      await chat.addMembers({
        conversationId: CONVERSATION,
        userId: ME,
        members: [
          { userId: NEW, name: "Nele", roles: ["pilot"] },
          { userId: "user-gast", name: "Gast", roles: ["passenger"] },
        ],
      });

      expect(db.conversationMember.createMany).toHaveBeenCalledWith({
        data: [
          {
            conversationId: CONVERSATION,
            userId: NEW,
            role: "member",
            viaRole: true,
          },
          {
            conversationId: CONVERSATION,
            userId: "user-gast",
            role: "member",
            viaRole: false,
          },
        ],
        skipDuplicates: true,
      });
    });

    it("adds whoever is new by hand and lifts an earlier opt-out", async () => {
      owner();

      await expect(
        chat.addMembers({
          conversationId: CONVERSATION,
          userId: ME,
          members: [
            { userId: OTHER, name: "Pernille", roles: [] },
            { userId: NEW, name: "Nele", roles: [] },
          ],
        }),
      ).resolves.toEqual({ added: [NEW] });

      expect(db.conversationMember.createMany).toHaveBeenCalledWith({
        data: [
          {
            conversationId: CONVERSATION,
            userId: NEW,
            role: "member",
            viaRole: false,
          },
        ],
        skipDuplicates: true,
      });
      expect(db.conversationOptOut.deleteMany).toHaveBeenCalledWith({
        where: { conversationId: CONVERSATION, userId: { in: [NEW] } },
      });
      expect(db.chatMessage.create.mock.calls[0][0].data).toMatchObject({
        meta: { type: "joined", actorUserId: NEW },
      });
    });

    it("does nothing when everyone is in already", async () => {
      owner();

      await expect(
        chat.addMembers({
          conversationId: CONVERSATION,
          userId: ME,
          members: [{ userId: OTHER, name: "Pernille", roles: [] }],
        }),
      ).resolves.toEqual({ added: [] });
      expect(db.conversationMember.createMany).not.toHaveBeenCalled();
    });

    it("refuses to grow a group past its cap", async () => {
      owner();
      db.conversationMember.findMany.mockResolvedValue(
        Array.from({ length: 1001 }, (_, index) => ({
          userId: `user-${index}`,
        })),
      );

      await expect(
        chat.addMembers({
          conversationId: CONVERSATION,
          userId: ME,
          members: [{ userId: NEW, name: "Nele", roles: [] }],
        }),
      ).rejects.toMatchObject({ code: "tooManyMembers" });
      expect(db.conversationMember.createMany).not.toHaveBeenCalled();
    });

    it("turns to announcements once the group outgrows a conversation", async () => {
      owner();
      db.conversationMember.findMany.mockResolvedValue(
        Array.from({ length: 100 }, (_, index) => ({
          userId: `user-${index}`,
        })),
      );

      await chat.addMembers({
        conversationId: CONVERSATION,
        userId: ME,
        members: [{ userId: NEW, name: "Nele", roles: [] }],
      });

      expect(db.conversation.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { announcementOnly: true } }),
      );
    });

    it("refuses a member who did not start the group", async () => {
      await expect(
        chat.addMembers({
          conversationId: CONVERSATION,
          userId: ME,
          members: [{ userId: NEW, name: "Nele", roles: [] }],
        }),
      ).rejects.toMatchObject({ code: "notOwner" });
      expect(db.conversationMember.createMany).not.toHaveBeenCalled();
    });
  });

  describe("removeMember", () => {
    const remove = () =>
      chat.removeMember({
        conversationId: CONVERSATION,
        userId: ME,
        member: { userId: OTHER, name: "Pernille" },
      });

    beforeEach(() =>
      db.conversationMember.findUnique.mockImplementation(
        async ({
          where,
        }: {
          where: { conversationId_userId: { userId: string } };
        }) =>
          where.conversationId_userId.userId === ME
            ? membership({ role: "owner" })
            : membership({ userId: OTHER }),
      ),
    );

    it("takes someone out and says so", async () => {
      await remove();

      expect(db.conversationMember.deleteMany).toHaveBeenCalledWith({
        where: { conversationId: CONVERSATION, userId: OTHER },
      });
      expect(db.conversationOptOut.createMany).toHaveBeenCalledWith({
        data: [{ conversationId: CONVERSATION, userId: OTHER }],
        skipDuplicates: true,
      });
      expect(db.chatMessage.create.mock.calls[0][0].data).toMatchObject({
        meta: { type: "departed", actorUserId: OTHER },
      });
      expect(publishToUsers).toHaveBeenCalledWith(
        expect.arrayContaining([OTHER]),
        expect.objectContaining({ type: "member.left", userId: OTHER }),
      );
    });

    it("keeps someone removed from a role group from coming back by it", async () => {
      db.conversation.findUnique.mockResolvedValue(
        conversation({ followsRole: "pilot" }),
      );

      await remove();

      expect(db.conversationOptOut.createMany).toHaveBeenCalledWith({
        data: [{ conversationId: CONVERSATION, userId: OTHER }],
        skipDuplicates: true,
      });
    });

    it("sends the owner to leave rather than remove themselves", async () => {
      await expect(
        chat.removeMember({
          conversationId: CONVERSATION,
          userId: ME,
          member: { userId: ME, name: "Anke" },
        }),
      ).rejects.toMatchObject({ code: "self" });
      expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
    });

    it("refuses a member who did not start the group", async () => {
      db.conversationMember.findUnique.mockResolvedValue(membership());

      await expect(remove()).rejects.toMatchObject({ code: "notOwner" });
      expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe("setFollowsRole", () => {
    const PILOT = "user-pia";
    const OPTED_OUT = "user-otto";
    const namesOf = jest.fn(
      async (ids: string[]) => new Map(ids.map((id) => [id, `name-${id}`])),
    );

    const roster = (
      rows: { userId: string; role?: string; viaRole?: boolean }[],
    ) =>
      db.conversationMember.findMany.mockResolvedValue(
        rows.map((row) => ({
          role: "member",
          viaRole: false,
          lastReadSeq: 0,
          joinedAt: new Date(),
          ...row,
        })),
      );

    it("unties a group and keeps everyone, now hand-picked", async () => {
      owner();
      db.conversation.findUnique.mockResolvedValue(
        conversation({ followsRole: "pilot" }),
      );
      roster([
        { userId: ME, role: "owner" },
        { userId: PILOT, viaRole: true },
      ]);

      await chat.setFollowsRole({
        conversationId: CONVERSATION,
        userId: ME,
        role: null,
        holderUserIds: [],
        namesOf,
      });

      expect(db.conversationMember.updateMany).toHaveBeenCalledWith({
        where: { conversationId: CONVERSATION },
        data: { viaRole: false },
      });
      expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
      expect(db.conversation.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { followsRole: null } }),
      );
      expect(db.chatMessage.create.mock.calls[0][0].data).toMatchObject({
        meta: { type: "roleChanged", actorUserId: ME },
      });
    });

    it("counts holders already in the group as in by the role from now on", async () => {
      owner();
      db.conversation.findUnique.mockResolvedValue(conversation());
      roster([
        { userId: ME, role: "owner" },
        { userId: PILOT, viaRole: false },
        { userId: OTHER, viaRole: false },
      ]);

      await chat.setFollowsRole({
        conversationId: CONVERSATION,
        userId: ME,
        role: "pilot",
        holderUserIds: [ME, PILOT],
        namesOf,
      });

      expect(db.conversationMember.updateMany).toHaveBeenCalledWith({
        where: { conversationId: CONVERSATION, userId: { in: [ME, PILOT] } },
        data: { viaRole: true },
      });
      expect(db.conversationMember.createMany).not.toHaveBeenCalled();
    });

    it("ties a group to a role: every holder joins, also one who left, those the old role brought leave, the hand-picked and the owner stay", async () => {
      owner();
      db.conversation.findUnique.mockResolvedValue(
        conversation({ followsRole: "passenger" }),
      );
      roster([
        { userId: ME, role: "owner", viaRole: true },
        { userId: OTHER, viaRole: false },
        { userId: "user-old-passenger", viaRole: true },
      ]);

      await chat.setFollowsRole({
        conversationId: CONVERSATION,
        userId: ME,
        role: "pilot",
        holderUserIds: [PILOT, OPTED_OUT],
        namesOf,
      });

      expect(db.conversationMember.deleteMany).toHaveBeenCalledWith({
        where: {
          conversationId: CONVERSATION,
          userId: { in: ["user-old-passenger"] },
        },
      });
      expect(db.conversationMember.createMany).toHaveBeenCalledWith({
        data: [
          {
            conversationId: CONVERSATION,
            userId: PILOT,
            role: "member",
            viaRole: true,
          },
          {
            conversationId: CONVERSATION,
            userId: OPTED_OUT,
            role: "member",
            viaRole: true,
          },
        ],
        skipDuplicates: true,
      });
      expect(db.conversationOptOut.deleteMany).toHaveBeenCalledWith({
        where: {
          conversationId: CONVERSATION,
          userId: { in: [PILOT, OPTED_OUT] },
        },
      });
      expect(namesOf).toHaveBeenCalledWith([
        PILOT,
        OPTED_OUT,
        "user-old-passenger",
      ]);
      expect(publishToUsers).toHaveBeenCalledWith(
        expect.any(Array),
        expect.objectContaining({
          type: "conversation.updated",
          patch: { followsRole: "pilot" },
        }),
      );
    });

    it("fills the group up again when its own role is chosen once more", async () => {
      owner();
      db.conversation.findUnique.mockResolvedValue(
        conversation({ followsRole: "pilot" }),
      );
      roster([
        { userId: ME, role: "owner" },
        { userId: "user-hand", viaRole: false },
      ]);

      await expect(
        chat.setFollowsRole({
          conversationId: CONVERSATION,
          userId: ME,
          role: "pilot",
          holderUserIds: [PILOT],
          namesOf,
        }),
      ).resolves.toEqual({ added: 1 });

      expect(db.conversationMember.createMany).toHaveBeenCalled();
      expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
      expect(db.conversation.update).not.toHaveBeenCalledWith(
        expect.objectContaining({ data: { followsRole: "pilot" } }),
      );
      expect(
        db.chatMessage.create.mock.calls.map(
          ([{ data }]: [{ data: { meta: { type: string } } }]) =>
            data.meta.type,
        ),
      ).toEqual(["joined"]);
    });

    it("does nothing when the role is chosen again and nobody is missing", async () => {
      owner();
      db.conversation.findUnique.mockResolvedValue(
        conversation({ followsRole: "pilot" }),
      );
      roster([
        { userId: ME, role: "owner" },
        { userId: PILOT, viaRole: true },
      ]);

      await expect(
        chat.setFollowsRole({
          conversationId: CONVERSATION,
          userId: ME,
          role: "pilot",
          holderUserIds: [PILOT],
          namesOf,
        }),
      ).resolves.toEqual({ added: 0 });

      expect(db.conversation.update).not.toHaveBeenCalled();
      expect(db.conversationMember.createMany).not.toHaveBeenCalled();
      expect(db.chatMessage.create).not.toHaveBeenCalled();
    });

    it("refuses a member who did not start the group", async () => {
      await expect(
        chat.setFollowsRole({
          conversationId: CONVERSATION,
          userId: ME,
          role: "pilot",
          holderUserIds: [PILOT],
          namesOf,
        }),
      ).rejects.toMatchObject({ code: "notOwner" });
      expect(db.conversationMember.createMany).not.toHaveBeenCalled();
    });

    it("refuses to grow a group past its cap", async () => {
      owner();
      roster([{ userId: ME, role: "owner" }]);

      await expect(
        chat.setFollowsRole({
          conversationId: CONVERSATION,
          userId: ME,
          role: "pilot",
          holderUserIds: Array.from({ length: 1001 }, (_, i) => `user-${i}`),
          namesOf,
        }),
      ).rejects.toMatchObject({ code: "tooManyMembers" });
      expect(db.conversationMember.createMany).not.toHaveBeenCalled();
    });
  });
});

describe("the member cap", () => {
  it("lets a role fill a group to the owner plus a thousand others, and no further", async () => {
    db.conversation.findMany.mockResolvedValue([
      { id: CONVERSATION, followsRole: "pilot" },
    ]);
    db.conversation.findUnique.mockResolvedValue(
      conversation({ followsRole: "pilot", announcementOnly: true }),
    );
    db.conversationMember.findUnique.mockResolvedValue(null);
    const full = (size: number) =>
      db.conversationMember.findMany.mockResolvedValue(
        Array.from({ length: size }, (_, index) => ({ userId: `u-${index}` })),
      );
    const follow = () =>
      chat.followRoleChange({
        chapterId: CHAPTER,
        userId: "user-new",
        roles: ["pilot"],
        name: "Neu",
      });

    full(1000);
    await expect(follow()).resolves.toBe(true);

    jest.clearAllMocks();
    db.conversation.findMany.mockResolvedValue([
      { id: CONVERSATION, followsRole: "pilot" },
    ]);
    db.conversation.findUnique.mockResolvedValue(
      conversation({ followsRole: "pilot", announcementOnly: true }),
    );
    db.conversationMember.findUnique.mockResolvedValue(null);
    full(1001);
    await expect(follow()).resolves.toBe(false);
    expect(db.conversationMember.createMany).not.toHaveBeenCalled();
  });
});

describe("managers", () => {
  const HEIR = "user-heir";
  const rows = (list: { userId: string; role?: string }[]) =>
    db.conversationMember.findMany.mockResolvedValue(
      list.map((row) => ({
        role: "member",
        viaRole: false,
        lastReadSeq: 0,
        joinedAt: new Date(),
        ...row,
      })),
    );
  const roleOf =
    (roles: Record<string, string>) =>
    async ({
      where,
    }: {
      where: { conversationId_userId: { userId: string } };
    }) => {
      const role = roles[where.conversationId_userId.userId];
      return role
        ? membership({ userId: where.conversationId_userId.userId, role })
        : null;
    };

  describe("setManager", () => {
    const make = (manager: boolean) =>
      chat.setManager({
        conversationId: CONVERSATION,
        userId: ME,
        member: { userId: OTHER, name: "Pernille" },
        manager,
      });

    it("lets a manager make someone a manager too, and tells them", async () => {
      db.conversationMember.findUnique.mockImplementation(
        roleOf({ [ME]: "owner", [OTHER]: "member" }),
      );
      rows([{ userId: ME, role: "owner" }, { userId: OTHER }]);

      await make(true);

      expect(db.conversationMember.updateMany).toHaveBeenCalledWith({
        where: { conversationId: CONVERSATION, userId: { in: [OTHER] } },
        data: { role: "owner" },
      });
      expect(db.chatMessage.create.mock.calls[0][0].data).toMatchObject({
        meta: { type: "madeManager", actorUserId: OTHER },
      });
      expect(publishToUsers).toHaveBeenCalledWith(
        expect.arrayContaining([OTHER]),
        {
          type: "member.role",
          conversationId: CONVERSATION,
          userId: OTHER,
          role: "owner",
        },
      );
    });

    it("stops at five managers", async () => {
      db.conversationMember.findUnique.mockImplementation(
        roleOf({ [ME]: "owner", [OTHER]: "member" }),
      );
      rows([
        ...Array.from({ length: 5 }, (_, i) => ({
          userId: `m-${i}`,
          role: "owner",
        })),
        { userId: OTHER },
      ]);

      await expect(make(true)).rejects.toMatchObject({
        code: "tooManyManagers",
      });
      expect(db.conversationMember.updateMany).not.toHaveBeenCalled();
    });

    it("steps someone down while another manager is left", async () => {
      db.conversationMember.findUnique.mockImplementation(
        roleOf({ [ME]: "owner", [OTHER]: "owner" }),
      );
      rows([
        { userId: ME, role: "owner" },
        { userId: OTHER, role: "owner" },
      ]);

      await make(false);

      expect(db.conversationMember.updateMany).toHaveBeenCalledWith({
        where: { conversationId: CONVERSATION, userId: { in: [OTHER] } },
        data: { role: "member" },
      });
      expect(db.chatMessage.create.mock.calls[0][0].data).toMatchObject({
        meta: { type: "unmadeManager", actorUserId: OTHER },
      });
    });

    it("never leaves a group without a manager", async () => {
      db.conversationMember.findUnique.mockImplementation(
        roleOf({ [ME]: "owner", [OTHER]: "owner" }),
      );
      rows([{ userId: OTHER, role: "owner" }, { userId: "x" }]);

      await expect(make(false)).rejects.toMatchObject({ code: "lastManager" });
    });

    it("leaves a manager who already is one alone, even with five managers", async () => {
      db.conversationMember.findUnique.mockImplementation(
        roleOf({ [ME]: "owner", [OTHER]: "owner" }),
      );
      rows([
        { userId: ME, role: "owner" },
        { userId: OTHER, role: "owner" },
        ...Array.from({ length: 3 }, (_, i) => ({
          userId: `m-${i}`,
          role: "owner",
        })),
      ]);

      await make(true);

      expect(db.conversationMember.updateMany).not.toHaveBeenCalled();
    });

    it("does nothing when nothing changes", async () => {
      db.conversationMember.findUnique.mockImplementation(
        roleOf({ [ME]: "owner", [OTHER]: "owner" }),
      );
      rows([
        { userId: ME, role: "owner" },
        { userId: OTHER, role: "owner" },
      ]);

      await make(true);

      expect(db.conversationMember.updateMany).not.toHaveBeenCalled();
      expect(db.chatMessage.create).not.toHaveBeenCalled();
    });

    it("refuses someone outside the group", async () => {
      db.conversationMember.findUnique.mockImplementation(
        roleOf({ [ME]: "owner" }),
      );
      rows([{ userId: ME, role: "owner" }]);

      await expect(make(true)).rejects.toMatchObject({ code: "notMember" });
    });

    it("refuses a member who does not manage the group", async () => {
      db.conversationMember.findUnique.mockImplementation(
        roleOf({ [ME]: "member", [OTHER]: "member" }),
      );

      await expect(make(true)).rejects.toMatchObject({ code: "notOwner" });
      expect(db.conversationMember.updateMany).not.toHaveBeenCalled();
    });

    it("leaves a ride chat's managers to the ride", async () => {
      db.conversation.findUnique.mockResolvedValue(
        conversation({ origin: "ride" }),
      );
      db.conversationMember.findUnique.mockImplementation(
        roleOf({ [ME]: "owner", [OTHER]: "member" }),
      );

      await expect(make(true)).rejects.toMatchObject({ code: "notOwner" });
    });
  });

  describe("leaving as the last manager", () => {
    beforeEach(() =>
      db.conversationMember.findUnique.mockResolvedValue(
        membership({ role: "owner" }),
      ),
    );

    it("needs someone to take over", async () => {
      rows([{ userId: ME, role: "owner" }, { userId: HEIR }]);

      await expect(
        chat.leaveGroup({ conversationId: CONVERSATION, userId: ME }),
      ).rejects.toMatchObject({ code: "lastManager" });
      expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
    });

    it("refuses an heir who is not in the group", async () => {
      rows([{ userId: ME, role: "owner" }, { userId: HEIR }]);

      await expect(
        chat.leaveGroup({
          conversationId: CONVERSATION,
          userId: ME,
          successor: { userId: "user-stranger", name: "Fremd" },
        }),
      ).rejects.toMatchObject({ code: "lastManager" });
      expect(db.conversationMember.updateMany).not.toHaveBeenCalled();
      expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
    });

    it("hands the group on, then leaves", async () => {
      rows([{ userId: ME, role: "owner" }, { userId: HEIR }]);

      await chat.leaveGroup({
        conversationId: CONVERSATION,
        userId: ME,
        successor: { userId: HEIR, name: "Erbin" },
      });

      expect(db.conversationMember.updateMany).toHaveBeenCalledWith({
        where: { conversationId: CONVERSATION, userId: { in: [HEIR] } },
        data: { role: "owner" },
      });
      expect(db.conversationMember.deleteMany).toHaveBeenCalledWith({
        where: { conversationId: CONVERSATION, userId: ME },
      });
      const lines = db.chatMessage.create.mock.calls.map(
        ([{ data }]: [{ data: { seq: number; meta: { type: string } } }]) => [
          data.meta.type,
          data.seq,
        ],
      );
      expect(lines).toEqual([
        ["madeManager", 8],
        ["left", 9],
      ]);
      expect(publishToUsers).toHaveBeenCalledWith(expect.any(Array), {
        type: "member.role",
        conversationId: CONVERSATION,
        userId: HEIR,
        role: "owner",
      });
    });

    it("leaves freely while another manager stays", async () => {
      rows([
        { userId: ME, role: "owner" },
        { userId: OTHER, role: "owner" },
        { userId: HEIR },
      ]);

      await chat.leaveGroup({ conversationId: CONVERSATION, userId: ME });

      expect(db.conversationMember.updateMany).not.toHaveBeenCalled();
      expect(db.conversationMember.deleteMany).toHaveBeenCalled();
    });

    it("only lets someone who may manage take over", async () => {
      rows([
        { userId: ME, role: "owner" },
        { userId: HEIR },
        { userId: OTHER },
      ]);

      await expect(
        chat.leaveGroup({
          conversationId: CONVERSATION,
          userId: ME,
          successor: { userId: OTHER, name: "Passagier" },
          eligibleUserIds: [ME, HEIR],
        }),
      ).rejects.toMatchObject({ code: "lastManager" });
      expect(db.conversationMember.updateMany).not.toHaveBeenCalled();
    });

    it("sends the last manager to add someone first when nobody left may manage", async () => {
      rows([{ userId: ME, role: "owner" }, { userId: OTHER }]);

      await expect(
        chat.leaveGroup({
          conversationId: CONVERSATION,
          userId: ME,
          eligibleUserIds: [ME],
        }),
      ).rejects.toMatchObject({ code: "noSuccessor" });
      expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
    });

    it("leaves freely as the very last person in the group", async () => {
      rows([{ userId: ME, role: "owner" }]);

      await chat.leaveGroup({ conversationId: CONVERSATION, userId: ME });

      expect(db.conversationMember.deleteMany).toHaveBeenCalled();
    });

    it("keeps even a ride chat's owner in it, since the ride decides who is in", async () => {
      db.conversation.findUnique.mockResolvedValue(
        conversation({ origin: "ride", rideId: "ride-1" }),
      );
      rows([{ userId: ME, role: "owner" }, { userId: HEIR }]);

      await expect(
        chat.leaveGroup({ conversationId: CONVERSATION, userId: ME }),
      ).rejects.toMatchObject({ code: "cannotLeaveRide" });
      expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
    });
  });
});

describe("leaveGroupsOfChapter", () => {
  const leave = () =>
    chat.leaveGroupsOfChapter(CHAPTER, { userId: OTHER, name: "Pernille" });

  it("takes someone out of every hand-made group of the chapter and says so", async () => {
    db.conversationMember.findMany
      .mockResolvedValueOnce([{ conversationId: CONVERSATION }])
      .mockResolvedValue([{ userId: ME }]);
    db.conversationMember.findUnique.mockResolvedValue(
      membership({ userId: OTHER }),
    );

    await expect(leave()).resolves.toBe(1);

    expect(db.conversationMember.findMany.mock.calls[0][0]).toMatchObject({
      where: {
        userId: OTHER,
        conversation: { kind: "group", origin: "manual", chapterId: CHAPTER },
      },
    });
    expect(db.conversationMember.deleteMany).toHaveBeenCalledWith({
      where: { conversationId: CONVERSATION, userId: OTHER },
    });
    expect(db.conversation.deleteMany).not.toHaveBeenCalled();
    expect(publishToUsers).toHaveBeenCalledWith([ME, OTHER], {
      type: "member.left",
      conversationId: CONVERSATION,
      userId: OTHER,
    });
    expect(db.chatMessage.create.mock.calls[0][0].data).toMatchObject({
      meta: { type: "departed", actorUserId: OTHER },
    });
  });

  it("deletes a group they were the last one in", async () => {
    db.conversationMember.findMany
      .mockResolvedValueOnce([{ conversationId: CONVERSATION }])
      .mockResolvedValue([]);
    db.conversationMember.findUnique.mockResolvedValue(
      membership({ userId: OTHER }),
    );

    await leave();

    expect(db.conversation.deleteMany).toHaveBeenCalledWith({
      where: { id: CONVERSATION },
    });
    expect(publishToUsers).toHaveBeenCalledWith([OTHER], {
      type: "member.left",
      conversationId: CONVERSATION,
      userId: OTHER,
    });
    expect(db.chatMessage.create).not.toHaveBeenCalled();
  });

  it("does nothing for a group they already left", async () => {
    db.conversationMember.findMany.mockResolvedValueOnce([
      { conversationId: CONVERSATION },
    ]);
    db.conversationMember.findUnique.mockResolvedValue(null);

    await leave();

    expect(db.conversationMember.deleteMany).not.toHaveBeenCalled();
    expect(publishToUsers).not.toHaveBeenCalled();
  });
});

describe("groups without a manager", () => {
  const rows = (list: { userId: string; role?: string }[]) =>
    db.conversationMember.findMany.mockResolvedValue(
      list.map((row) => ({
        role: "member",
        viaRole: false,
        lastReadSeq: 0,
        joinedAt: new Date(),
        mutedUntil: null,
        ...row,
      })),
    );

  describe("stepDown", () => {
    it("takes the manager role from someone who may no longer run the group, even the last one", async () => {
      rows([{ userId: ME, role: "owner" }, { userId: OTHER }]);

      await expect(
        chat.stepDown(CONVERSATION, { userId: ME, name: "Anke" }),
      ).resolves.toBe(true);

      expect(db.conversationMember.updateMany).toHaveBeenCalledWith({
        where: { conversationId: CONVERSATION, userId: { in: [ME] } },
        data: { role: "member" },
      });
      expect(db.chatMessage.create.mock.calls[0][0].data).toMatchObject({
        meta: { type: "unmadeManager", actorUserId: ME },
      });
      expect(publishToUsers).toHaveBeenCalledWith(expect.any(Array), {
        type: "member.role",
        conversationId: CONVERSATION,
        userId: ME,
        role: "member",
      });
    });

    it("never promotes anyone in their place", async () => {
      rows([{ userId: ME, role: "owner" }, { userId: OTHER }]);

      await chat.stepDown(CONVERSATION, { userId: ME, name: "Anke" });

      expect(db.conversationMember.updateMany).toHaveBeenCalledTimes(1);
      expect(db.conversationMember.updateMany).not.toHaveBeenCalledWith(
        expect.objectContaining({ data: { role: "owner" } }),
      );
    });

    it("does nothing for someone who left the group meanwhile", async () => {
      rows([{ userId: OTHER, role: "owner" }]);

      await expect(
        chat.stepDown(CONVERSATION, { userId: ME, name: "Anke" }),
      ).resolves.toBe(false);
      expect(db.conversationMember.updateMany).not.toHaveBeenCalled();
      expect(publishToUsers).not.toHaveBeenCalled();
    });

    it("does nothing for someone who does not manage", async () => {
      rows([{ userId: ME }, { userId: OTHER, role: "owner" }]);

      await expect(
        chat.stepDown(CONVERSATION, { userId: ME, name: "Anke" }),
      ).resolves.toBe(false);
      expect(db.conversationMember.updateMany).not.toHaveBeenCalled();
    });
  });

  describe("takeOver", () => {
    it("makes a member the manager of a group nobody manages", async () => {
      rows([{ userId: ME }, { userId: OTHER }]);

      await chat.takeOver(CONVERSATION, { userId: ME, name: "Anke" });

      expect(db.conversationMember.updateMany).toHaveBeenCalledWith({
        where: { conversationId: CONVERSATION, userId: { in: [ME] } },
        data: { role: "owner" },
      });
      expect(db.chatMessage.create.mock.calls[0][0].data).toMatchObject({
        meta: { type: "madeManager", actorUserId: ME },
      });
    });

    it("refuses while someone manages the group", async () => {
      rows([{ userId: ME }, { userId: OTHER, role: "owner" }]);

      await expect(
        chat.takeOver(CONVERSATION, { userId: ME, name: "Anke" }),
      ).rejects.toMatchObject({ code: "stillManaged" });
      expect(db.conversationMember.updateMany).not.toHaveBeenCalled();
    });

    it("refuses someone outside the group", async () => {
      rows([{ userId: OTHER }]);

      await expect(
        chat.takeOver(CONVERSATION, { userId: ME, name: "Anke" }),
      ).rejects.toMatchObject({ code: "notMember" });
    });

    it("leaves a ride chat to its ride", async () => {
      db.conversation.findUnique.mockResolvedValue(
        conversation({ origin: "ride" }),
      );
      rows([{ userId: ME }]);

      await expect(
        chat.takeOver(CONVERSATION, { userId: ME, name: "Anke" }),
      ).rejects.toMatchObject({ code: "notOwner" });
    });
  });
});
