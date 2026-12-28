import { z } from "zod";
import { chapters } from "@/features/chapters";
import { DEFAULT_CHAPTER_SETTINGS } from "@/features/chapters/schemas";
import { membership } from "@/features/membership";
import { notifications } from "@/features/notifications";
import { profile } from "@/features/profile";
import { queue } from "@/lib/events/queues";
import { kindOf } from "@/use-cases/notifications/kinds";
import { notify } from "@/use-cases/notifications/notify";
import type { Envelope } from "@/lib/events/catalog";

jest.mock("@/features/chapters", () => ({
  chapters: {
    getChapter: jest.fn(),
    getCountry: jest.fn(),
    getSettings: jest.fn(),
  },
}));
jest.mock("@/features/membership", () => ({
  membership: { listChapterAdmins: jest.fn() },
}));
jest.mock("@/features/notifications", () => ({
  notifications: { create: jest.fn() },
}));
jest.mock("@/features/profile", () => ({ profile: { getProfile: jest.fn() } }));
jest.mock("@/features/passengers", () => ({
  passengers: { getOwnPassenger: jest.fn() },
}));
jest.mock("@/lib/events/queues", () => {
  const adds = new Map<string, jest.Mock>();
  return {
    QUEUE: {
      events: "events",
      handlers: "handlers",
      email: "email",
      push: "push",
    },
    queue: jest.fn((name: string) => {
      const cached = adds.get(name);
      if (cached) return { add: cached };
      const add = jest.fn(async () => ({}));
      adds.set(name, add);
      return { add };
    }),
  };
});
jest.mock("@/use-cases/notifications/kinds", () => {
  const actual = jest.requireActual("@/use-cases/notifications/kinds");
  return { ...actual, kindOf: jest.fn(actual.kindOf) };
});

const getChapter = chapters.getChapter as jest.Mock;
const getSettings = chapters.getSettings as jest.Mock;
const listChapterAdmins = membership.listChapterAdmins as jest.Mock;
const create = notifications.create as jest.Mock;
const getProfile = profile.getProfile as jest.Mock;
const kindOfMock = kindOf as jest.Mock;
const addTo = (name: string) =>
  (queue as jest.Mock)(name).add as jest.Mock<Promise<unknown>>;

const decided: Envelope = {
  id: "event-1",
  event: {
    type: "pilotApplication.decided",
    applicationId: "app-1",
    chapterId: "chapter-muenchen",
    userId: "user-pernille",
    actorUserId: "user-anke",
    approved: true,
    note: null,
  },
};

const submitted: Envelope = {
  id: "event-2",
  event: {
    type: "pilotApplication.submitted",
    applicationId: "app-1",
    chapterId: "chapter-muenchen",
    userId: "user-pernille",
    actorUserId: "user-pernille",
  },
};

const joined: Envelope = {
  id: "event-3",
  event: {
    type: "chapter.memberJoined",
    chapterId: "chapter-muenchen",
    userId: "user-pernille",
    actorUserId: "user-bo",
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  getChapter.mockResolvedValue({ name: "München" });
  getSettings.mockResolvedValue(DEFAULT_CHAPTER_SETTINGS);
  getProfile.mockResolvedValue({ name: "Pernille Holm" });
  listChapterAdmins.mockResolvedValue([{ userId: "user-anke" }]);
  create.mockResolvedValue({ id: "notif-1" });
});

describe("notify", () => {
  it("writes each recipient's row as the kind addresses it", async () => {
    kindOfMock.mockReturnValueOnce({
      event: "pilotApplication.decided",
      category: "application",
      policy: { push: false, email: "never", optional: false },
      payload: z.object({ reader: z.string().optional() }),
      recipients: async () => ["user-a", "user-b"],
      params: async () => ({}),
      forRecipient: (params: object, recipientUserId: string) => ({
        ...params,
        reader: recipientUserId,
      }),
      href: () => "/somewhere",
      message: () => ({}),
    });
    await notify(decided);
    expect(create.mock.calls.map(([input]) => input.payload)).toEqual([
      { reader: "user-a" },
      { reader: "user-b" },
    ]);
  });

  it("keeps the bell quiet for someone who switched the kind off", async () => {
    kindOfMock.mockReturnValueOnce({
      event: "report.submitted",
      category: "moderation",
      policy: { push: true, email: "always", optional: false },
      switches: { push: "notifyReportPush", email: "notifyReportEmail" },
      payload: z.object({}),
      recipients: async () => ["user-loud", "user-quiet"],
      params: async () => ({}),
      href: () => "/somewhere",
      message: () => ({}),
    });
    getProfile.mockImplementation(async (id: string) => ({
      notifyReportPush: id === "user-loud",
    }));
    await notify(decided);

    const rows = create.mock.calls.map(([input]) => input);
    expect(rows).toEqual([
      expect.not.objectContaining({ seen: expect.anything() }),
      expect.objectContaining({ recipientUserId: "user-quiet", seen: true }),
    ]);
  });

  it("writes one inbox row per recipient, in parameters not sentences", async () => {
    await notify(decided);

    expect(create).toHaveBeenCalledWith({
      eventId: "event-1",
      recipientUserId: "user-pernille",
      category: "application",
      href: "/pilot",
      payload: { chapterName: "München", approved: true, note: null },
    });
  });

  it("writes a row for every chapter admin an event concerns", async () => {
    listChapterAdmins.mockResolvedValue([
      { userId: "user-anke" },
      { userId: "user-bo" },
    ]);

    await notify(submitted);

    expect(create.mock.calls.map(([input]) => input.recipientUserId)).toEqual([
      "user-anke",
      "user-bo",
    ]);
  });

  it("queues one delivery per channel, keyed for deduplication", async () => {
    await notify(decided);

    expect(queue).toHaveBeenCalledWith("push");
    expect(queue).toHaveBeenCalledWith("email");
    expect(addTo("push")).toHaveBeenCalledWith(
      "push",
      { notificationId: "notif-1" },
      { jobId: "notif-1-push" },
    );
    expect(addTo("email")).toHaveBeenCalledWith(
      "email",
      { notificationId: "notif-1" },
      { jobId: "notif-1-email" },
    );
  });

  it("parks the mail of an ifNoPush kind behind the push", async () => {
    await notify(submitted);

    expect(addTo("push")).toHaveBeenCalledWith(
      "push",
      { notificationId: "notif-1" },
      { jobId: "notif-1-push" },
    );
    expect(addTo("email")).toHaveBeenCalledWith(
      "email",
      { notificationId: "notif-1" },
      { jobId: "notif-1-email", delay: 120_000 },
    );
  });

  it("queues nothing at all for an inbox-only kind", async () => {
    await notify(joined);

    expect(create).toHaveBeenCalledTimes(1);
    expect(addTo("push")).not.toHaveBeenCalled();
    expect(addTo("email")).not.toHaveBeenCalled();
  });

  it("leaves the actor out of the recipients", async () => {
    listChapterAdmins.mockResolvedValue([
      { userId: "user-anke" },
      { userId: "user-bo" },
    ]);

    await notify(joined);

    expect(create.mock.calls.map(([input]) => input.recipientUserId)).toEqual([
      "user-anke",
    ]);
  });

  it("writes one row for a person a kind names twice", async () => {
    kindOfMock.mockReturnValueOnce({
      ...jest
        .requireActual("@/use-cases/notifications/kinds")
        .kindOf("pilotApplication.decided"),
      recipients: async () => ["user-a", "user-b", "user-a"],
    });

    await notify(decided);

    expect(create.mock.calls.map(([input]) => input.recipientUserId)).toEqual([
      "user-a",
      "user-b",
    ]);
  });

  it("passes a kind's collapse key on to the inbox row", async () => {
    kindOfMock.mockReturnValueOnce({
      ...jest
        .requireActual("@/use-cases/notifications/kinds")
        .kindOf("pilotApplication.decided"),
      collapseKey: () => "application:app-1",
    });

    await notify(decided);

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ collapseKey: "application:app-1" }),
    );
  });

  it("refuses an event nobody defined a kind for", async () => {
    const unknown = {
      id: "event-9",
      event: { ...decided.event, type: "ride.requested" },
    } as unknown as Envelope;

    await expect(notify(unknown)).rejects.toThrow("no kind for ride.requested");
    expect(create).not.toHaveBeenCalled();
  });
});
