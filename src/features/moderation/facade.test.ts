import { moderation, type ReviewReach } from "@/features/moderation";
import type { NewReport } from "@/features/moderation/facade";
import { Prisma } from "@/generated/prisma/client";
import { domainCode } from "@/lib/domain-error";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    contentReport: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  },
}));

const emitted: unknown[] = [];
jest.mock("@/lib/events", () => ({
  transaction: (
    fn: (tx: object, emit: (event: unknown) => Promise<void>) => unknown,
  ) =>
    fn(jest.requireMock("@/lib/prisma").prisma, async (event) => {
      emitted.push(event);
    }),
}));

const db = prisma.contentReport as unknown as Record<
  | "create"
  | "findUnique"
  | "findFirst"
  | "findMany"
  | "count"
  | "updateMany"
  | "deleteMany",
  jest.Mock
>;

const REPORTER = "user-reporter";
const REPORTED = "user-reported";
const ADMIN = "user-admin";
const TEXT = "You are not welcome here";

const report: NewReport = {
  kind: "message",
  reason: "harassment",
  note: "It happens every week",
  reporterUserId: REPORTER,
  reportedUserId: REPORTED,
  reportedPassengerId: null,
  managerUserId: null,
  aboutAdmin: false,
  chapterId: "berlin",
  message: { id: "message-1", text: TEXT, sentAt: new Date("2026-12-20") },
};

const reach: ReviewReach = {
  reviewerId: ADMIN,
  everywhere: false,
  chapterIds: ["berlin"],
  countryChapterIds: [],
};

const codeOf = (run: Promise<unknown>) => run.then(() => null, domainCode);

const stored = () => db.create.mock.calls[0][0].data;

const ORIGINAL_KEY = process.env.CHAT_MASTER_KEY;
beforeAll(() => {
  process.env.CHAT_MASTER_KEY = Buffer.alloc(32, 7).toString("base64");
});
afterAll(() => {
  process.env.CHAT_MASTER_KEY = ORIGINAL_KEY;
});

beforeEach(() => {
  jest.clearAllMocks();
  emitted.length = 0;
  db.create.mockResolvedValue({ id: "report-1" });
  db.updateMany.mockResolvedValue({ count: 1 });
  db.findMany.mockResolvedValue([]);
});

describe("submit", () => {
  it("stores the message and the note unreadable, and reads them back", async () => {
    await moderation.submit(report);

    const row = stored();
    for (const bytes of [row.messageText, row.note])
      expect(Buffer.from(bytes).toString("utf8")).not.toMatch(/welcome|week/);

    db.findFirst.mockResolvedValue({
      ...row,
      message: { deletedAt: null },
      decisionNote: null,
    });
    expect(await moderation.getReport("report-1", reach)).toMatchObject({
      messageText: TEXT,
      note: "It happens every week",
      decisionNote: null,
      messageGone: false,
    });
  });

  it("announces the report with ids only", async () => {
    await moderation.submit(report);

    expect(emitted).toEqual([
      {
        type: "report.submitted",
        reportId: "report-1",
        chapterId: "berlin",
        actorUserId: REPORTER,
      },
    ]);
  });

  it("takes one open report per person and thing", async () => {
    db.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("taken", {
        code: "P2002",
        clientVersion: "test",
      }),
    );

    expect(await codeOf(moderation.submit(report))).toBe("alreadyReported");
  });
});

describe("who sees a report", () => {
  const whereOf = () => db.findFirst.mock.calls[0][0].where;

  it.each(["reporterUserId", "reportedUserId", "managerUserId"])(
    "never shows a report to the reviewer when they are its %s",
    async (party) => {
      db.findFirst.mockResolvedValue(null);
      await moderation.getReport("report-1", { ...reach, everywhere: true });

      expect(whereOf().AND).toContainEqual({
        OR: [{ [party]: null }, { [party]: { not: ADMIN } }],
      });
    },
  );

  it("never shows a report about a rider to who looks after them now", async () => {
    db.findFirst.mockResolvedValue(null);
    await moderation.getReport("report-1", { ...reach, everywhere: true });

    expect(whereOf().AND).toContainEqual({
      OR: [
        { reportedPassengerId: null },
        { reportedPassenger: { managedByUserId: { not: ADMIN } } },
      ],
    });
  });

  it("keeps reports about admins from chapter admins", async () => {
    db.findFirst.mockResolvedValue(null);
    await moderation.getReport("report-1", {
      ...reach,
      countryChapterIds: ["aarhus"],
    });

    expect(whereOf().AND).toContainEqual({
      OR: [
        { aboutAdmin: false, chapterId: { in: ["berlin"] } },
        { aboutAdmin: true, chapterId: { in: ["aarhus"] } },
      ],
    });
  });
});

describe("countOpenReports", () => {
  it.each([null, ["berlin"]])(
    "counts exactly what the open list shows (chapters: %j)",
    async (chapterIds) => {
      db.count.mockResolvedValue(2);

      expect(await moderation.countOpenReports(reach, chapterIds)).toBe(2);
      await moderation.listReports(reach, { open: true, chapterIds });
      expect(db.count.mock.calls[0][0].where).toEqual(
        db.findMany.mock.calls[0][0].where,
      );
    },
  );
});

describe("getReportRouting", () => {
  it("holds whoever fills in a profile answerable for it", async () => {
    db.findUnique.mockResolvedValue({
      reporterUserId: REPORTER,
      reportedUserId: null,
      managerUserId: "user-carer",
      reportedPassenger: { managedByUserId: "user-new-carer" },
    });

    expect(await moderation.getReportRouting("report-1")).toMatchObject({
      answerableUserId: "user-carer",
      involvedUserIds: [REPORTER, null, "user-carer", "user-new-carer"],
    });
  });

  it("holds a person answerable for themself otherwise", async () => {
    db.findUnique.mockResolvedValue({
      reporterUserId: REPORTER,
      reportedUserId: REPORTED,
      managerUserId: null,
      reportedPassenger: null,
    });

    expect(await moderation.getReportRouting("report-1")).toMatchObject({
      answerableUserId: REPORTED,
    });
  });
});

describe("decide", () => {
  const open = async () => {
    await moderation.submit(report);
    db.findUnique.mockResolvedValue({ ...stored(), status: "open" });
    emitted.length = 0;
  };
  const decide = (outcome: "kept" | "removed", note: string | null = null) =>
    moderation.decide("report-1", { outcome, note, actorUserId: ADMIN });

  it("frees the person to report again and tells both sides of a removal", async () => {
    await open();
    await decide("removed");

    expect(db.updateMany).toHaveBeenCalledWith({
      where: { id: "report-1", status: { in: ["open", "kept"] } },
      data: expect.objectContaining({
        status: "removed",
        decidedByUserId: ADMIN,
        openKey: null,
      }),
    });
    expect(emitted).toEqual([
      expect.objectContaining({
        type: "report.decided",
        outcome: "removed",
        tellReporter: true,
        tellReported: true,
      }),
    ]);
    expect(JSON.stringify(emitted)).not.toMatch(/user-report/);
  });

  it("records a removal over a decision to keep that came in between", async () => {
    await open();
    db.findUnique.mockResolvedValue({ ...stored(), status: "kept" });
    await decide("removed");

    expect(emitted).toEqual([
      expect.objectContaining({
        outcome: "removed",
        tellReporter: false,
        tellReported: true,
      }),
    ]);
  });

  it("never keeps what another admin already decided", async () => {
    await open();
    await decide("kept");

    expect(db.updateMany.mock.calls[0][0].where.status).toEqual({
      in: ["open"],
    });
  });

  it("settles the other reports about a removed message, telling its sender once", async () => {
    await open();
    db.findMany.mockResolvedValue([{ id: "report-2", chapterId: "berlin" }]);
    await decide("removed");

    expect(emitted).toHaveLength(2);
    expect(emitted[1]).toMatchObject({
      reportId: "report-2",
      tellReporter: true,
      tellReported: false,
    });
  });

  it("announces nothing for another report that was decided meanwhile", async () => {
    await open();
    db.findMany.mockResolvedValue([{ id: "report-2", chapterId: "berlin" }]);
    db.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    await decide("removed");

    expect(emitted).toHaveLength(1);
  });

  it("leaves the other reports open when nothing is removed", async () => {
    await open();
    await decide("kept");

    expect(db.findMany).not.toHaveBeenCalled();
    expect(emitted).toHaveLength(1);
  });

  it("lets only the first of two admins decide", async () => {
    await open();
    db.updateMany.mockResolvedValue({ count: 0 });

    expect(await codeOf(decide("removed"))).toBe("alreadyDecided");
    expect(emitted).toEqual([]);
  });

  it("knows no report that is gone", async () => {
    db.findUnique.mockResolvedValue(null);
    expect(await codeOf(decide("kept"))).toBe("unknownReport");
  });
});

describe("pruneDecidedReports", () => {
  it("deletes only decided reports, 60 days after the decision", async () => {
    db.deleteMany.mockResolvedValue({ count: 3 });

    expect(
      await moderation.pruneDecidedReports(new Date("2027-03-02T04:30:00Z")),
    ).toBe(3);
    expect(db.deleteMany).toHaveBeenCalledWith({
      where: {
        status: { not: "open" },
        decidedAt: { lt: new Date("2027-01-01T04:30:00Z") },
      },
    });
  });
});
