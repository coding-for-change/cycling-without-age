import { admins } from "@/features/admins";
import { chapters } from "@/features/chapters";
import { chat } from "@/features/chat";
import { membership } from "@/features/membership";
import { moderation, type ReportTarget } from "@/features/moderation";
import { domainCode } from "@/lib/domain-error";
import { reportContent } from "@/use-cases/moderation/report-content";
import { relationTo, resolvePerson } from "@/use-cases/person-access";

jest.mock("@/features/admins", () => ({ admins: { isSuperadmin: jest.fn() } }));
jest.mock("@/features/chapters", () => ({
  chapters: { listCountriesAdministeredBy: jest.fn() },
}));
jest.mock("@/features/chat", () => ({
  chat: {
    getMessage: jest.fn(),
    getConversation: jest.fn(),
    shareConversation: jest.fn(),
  },
}));
jest.mock("@/features/membership", () => ({
  membership: { listMembershipsOfUser: jest.fn() },
}));
jest.mock("@/features/moderation", () => ({
  moderation: { submit: jest.fn() },
}));
jest.mock("@/use-cases/person-access", () => ({
  canEdit: (relation: string | null) =>
    relation === "self" || relation === "manager",
  relationTo: jest.fn(),
  resolvePerson: jest.fn(),
}));

const getMessage = chat.getMessage as jest.Mock;
const getConversation = chat.getConversation as jest.Mock;
const shareConversation = chat.shareConversation as jest.Mock;
const memberships = membership.listMembershipsOfUser as jest.Mock;
const countries = chapters.listCountriesAdministeredBy as jest.Mock;
const isSuperadmin = admins.isSuperadmin as jest.Mock;
const submit = moderation.submit as jest.Mock;
const relation = relationTo as jest.Mock;
const resolve = resolvePerson as jest.Mock;

const ME = "user-me";
const OTHER = "user-other";
const viewer = {
  user: { id: ME },
  access: {
    role: null,
    countryAdminOf: [],
    memberships: [{ chapterId: "berlin", roles: ["passenger" as const] }],
  },
};

const message = (over: object = {}) => ({
  id: "message-1",
  conversationId: "conversation-1",
  senderId: OTHER,
  kind: "text",
  text: "Hello",
  deletedAt: null,
  createdAt: "2026-12-20T10:00:00.000Z",
  ...over,
});

const person = (over: object = {}) => ({
  subject: { kind: "user", id: OTHER },
  managedByUserId: null,
  managedAccount: false,
  chapterIds: ["munich", "berlin"],
  ...over,
});

const MESSAGE: ReportTarget = { kind: "message", messageId: "message-1" };
const PERSON: ReportTarget = {
  kind: "person",
  subject: { kind: "user", id: OTHER },
};

const report = (target: ReportTarget) =>
  reportContent(viewer, { target, reason: "spam", note: null });
const codeOf = (target: ReportTarget) =>
  report(target).then(() => null, domainCode);
const submitted = () => submit.mock.calls[0][0];

beforeEach(() => {
  jest.clearAllMocks();
  getMessage.mockResolvedValue(message());
  getConversation.mockResolvedValue({ chapterId: "munich" });
  shareConversation.mockResolvedValue(false);
  memberships.mockResolvedValue([{ chapterId: "berlin", roles: ["pilot"] }]);
  countries.mockResolvedValue([]);
  isSuperadmin.mockResolvedValue(false);
  resolve.mockResolvedValue(person());
  relation.mockResolvedValue("peer");
});

describe("reporting a message", () => {
  it("copies that one message, its sender and the chapter of the chat", async () => {
    await report(MESSAGE);

    expect(submitted()).toEqual({
      kind: "message",
      reason: "spam",
      note: null,
      reporterUserId: ME,
      reportedUserId: OTHER,
      reportedPassengerId: null,
      managerUserId: null,
      aboutAdmin: false,
      chapterId: "munich",
      message: {
        id: "message-1",
        text: "Hello",
        sentAt: new Date("2026-12-20T10:00:00.000Z"),
      },
    });
  });

  it.each([
    ["the chapter both share", ["munich", "berlin"], "berlin"],
    ["the sender's chapter when they share none", ["munich"], "munich"],
    ["the reporter's chapter when the sender has none", [], "berlin"],
  ])(
    "goes to %s when the chat has none",
    async (_label, chapterIds, expected) => {
      getConversation.mockResolvedValue({ chapterId: null });
      resolve.mockResolvedValue(person({ chapterIds }));
      await report(MESSAGE);
      expect(submitted().chapterId).toBe(expected);
    },
  );

  it("reads as missing to someone outside the chat", async () => {
    getConversation.mockResolvedValue(null);
    expect(await codeOf(MESSAGE)).toBe("unknownMessage");
    expect(getConversation).toHaveBeenCalledWith("conversation-1", ME);
    expect(submit).not.toHaveBeenCalled();
  });

  it.each([
    ["missing", null],
    ["deleted", message({ deletedAt: "2026-12-21T10:00:00.000Z" })],
    ["a system line", message({ kind: "system", senderId: null })],
  ])("refuses a message that is %s", async (_label, found) => {
    getMessage.mockResolvedValue(found);
    expect(await codeOf(MESSAGE)).toBe("unknownMessage");
  });

  it("refuses one's own message", async () => {
    getMessage.mockResolvedValue(message({ senderId: ME }));
    expect(await codeOf(MESSAGE)).toBe("self");
  });
});

describe("reporting a person", () => {
  it("goes to the chapter both share", async () => {
    await report(PERSON);
    expect(submitted()).toMatchObject({
      kind: "person",
      reportedUserId: OTHER,
      chapterId: "berlin",
      message: null,
    });
  });

  it("keeps a rider without an account apart from who looks after them", async () => {
    resolve.mockResolvedValue(
      person({
        subject: { kind: "passenger", id: "rider-1" },
        managedByUserId: "user-carer",
        managedAccount: true,
      }),
    );
    await report({
      kind: "person",
      subject: { kind: "passenger", id: "rider-1" },
    });
    expect(submitted()).toMatchObject({
      reportedUserId: null,
      reportedPassengerId: "rider-1",
      managerUserId: "user-carer",
    });
  });

  it("asks who runs something of the helper who fills in the profile", async () => {
    resolve.mockResolvedValue(
      person({ managedByUserId: "user-helper", managedAccount: true }),
    );
    await report(PERSON);

    expect(submitted()).toMatchObject({
      reportedUserId: OTHER,
      managerUserId: "user-helper",
    });
    expect(memberships).toHaveBeenCalledWith("user-helper");
  });

  it("holds people answerable for themselves once the account is theirs", async () => {
    resolve.mockResolvedValue(person({ managedByUserId: "user-helper" }));
    await report(PERSON);
    expect(submitted().managerUserId).toBeNull();
  });

  it("reads as missing to someone who cannot see them", async () => {
    relation.mockResolvedValue(null);
    expect(await codeOf(PERSON)).toBe("unknownPerson");
    expect(submit).not.toHaveBeenCalled();
  });

  it("is open to someone who only shares a chat with them", async () => {
    relation.mockResolvedValue(null);
    shareConversation.mockResolvedValue(true);
    expect(await codeOf(PERSON)).toBeNull();
    expect(shareConversation).toHaveBeenCalledWith(ME, OTHER);
  });

  it.each(["self", "manager"])(
    "refuses one's own profile (%s)",
    async (own) => {
      relation.mockResolvedValue(own);
      expect(await codeOf(PERSON)).toBe("self");
    },
  );
});

describe("a report about someone who runs something", () => {
  it.each([
    [
      "a chapter",
      () =>
        memberships.mockResolvedValue([
          { chapterId: "elsewhere", roles: ["admin"] },
        ]),
    ],
    ["a country", () => countries.mockResolvedValue(["de"])],
    ["everything", () => isSuperadmin.mockResolvedValue(true)],
  ])("is marked when they run %s", async (_label, arrange) => {
    arrange();
    await report(PERSON);
    expect(submitted().aboutAdmin).toBe(true);
  });
});
