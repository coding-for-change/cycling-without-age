import { EDIT_WINDOW_MS, type ChatMessageView } from "../schemas";
import { permissionsFor, toggledReactions } from "./message-permissions";

const ME = "me";
const NOW = Date.parse("2026-09-17T10:05:00.000Z");

const message = (over: Partial<ChatMessageView> = {}): ChatMessageView => ({
  id: "m1",
  conversationId: "c1",
  seq: 1,
  senderId: ME,
  kind: "text",
  text: "hello",
  meta: null,
  replyTo: null,
  clientId: null,
  editedAt: null,
  deletedAt: null,
  createdAt: "2026-09-17T10:00:00.000Z",
  reactions: [],
  ...over,
});

const allowed = (
  over: Partial<ChatMessageView> = {},
  context: Partial<{ frozen: boolean; canWrite: boolean; now: number }> = {},
) =>
  permissionsFor(message(over), {
    viewerId: ME,
    frozen: false,
    canWrite: true,
    now: NOW,
    ...context,
  });

describe("permissionsFor", () => {
  it("lets the sender do everything inside the edit window", () => {
    expect(allowed()).toEqual({
      react: true,
      reply: true,
      edit: true,
      remove: true,
    });
  });

  it("closes editing once the window has passed, deleting stays", () => {
    const later = Date.parse("2026-09-17T10:00:00.000Z") + EDIT_WINDOW_MS + 1;
    expect(allowed({}, { now: later })).toMatchObject({
      edit: false,
      remove: true,
    });
  });

  it("lets others react and reply but never edit or delete", () => {
    expect(allowed({ senderId: "someone" })).toEqual({
      react: true,
      reply: true,
      edit: false,
      remove: false,
    });
  });

  it("keeps a wrapped-up chat read-only", () => {
    expect(allowed({}, { frozen: true })).toEqual({
      react: false,
      reply: false,
      edit: false,
      remove: false,
    });
  });

  it("still allows reactions where only managers write", () => {
    expect(allowed({ senderId: "manager" }, { canWrite: false })).toEqual({
      react: true,
      reply: false,
      edit: false,
      remove: false,
    });
  });

  it("offers nothing on deleted, unsent or system messages", () => {
    const none = { react: false, reply: false, edit: false, remove: false };
    expect(allowed({ deletedAt: "2026-09-17T10:01:00.000Z" })).toEqual(none);
    expect(allowed({ seq: -1 })).toEqual(none);
    expect(allowed({ kind: "system", senderId: null })).toEqual(none);
  });
});

describe("toggledReactions", () => {
  it("adds a new emoji with the viewer", () => {
    expect(toggledReactions([], "👍", ME)).toEqual([
      { emoji: "👍", userIds: [ME] },
    ]);
  });

  it("joins an emoji others already chose", () => {
    expect(
      toggledReactions([{ emoji: "👍", userIds: ["a"] }], "👍", ME),
    ).toEqual([{ emoji: "👍", userIds: ["a", ME] }]);
  });

  it("takes the viewer back out and keeps the others", () => {
    expect(
      toggledReactions([{ emoji: "👍", userIds: ["a", ME] }], "👍", ME),
    ).toEqual([{ emoji: "👍", userIds: ["a"] }]);
  });

  it("drops an emoji nobody has left", () => {
    expect(
      toggledReactions(
        [
          { emoji: "👍", userIds: [ME] },
          { emoji: "❤️", userIds: ["a"] },
        ],
        "👍",
        ME,
      ),
    ).toEqual([{ emoji: "❤️", userIds: ["a"] }]);
  });
});
