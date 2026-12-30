import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { activity } from "@/lib/activity";

jest.mock("@/lib/prisma", () => ({
  prisma: { activityEvent: { create: jest.fn(), findMany: jest.fn() } },
}));

const db = prisma as unknown as {
  activityEvent: { create: jest.Mock; findMany: jest.Mock };
};

beforeEach(() => jest.clearAllMocks());

describe("recording an event", () => {
  it("refuses a type the enum does not know, before any DB call", async () => {
    await expect(
      activity.record({ userId: "u1", type: "sabotage" as never }),
    ).rejects.toThrow();
    expect(db.activityEvent.create).not.toHaveBeenCalled();
  });

  it("stores an event with no chapter as a global one", async () => {
    await activity.record({
      userId: "u1",
      type: "emailSent",
      payload: { template: "applicationApproved" },
    });
    expect(db.activityEvent.create).toHaveBeenCalledWith({
      data: {
        userId: "u1",
        type: "emailSent",
        actorUserId: null,
        chapterId: null,
        embedId: null,
        passengerId: null,
        payload: { template: "applicationApproved" },
      },
    });
  });
});

describe("recording what a since deleted account did", () => {
  const promoted = {
    userId: "successor",
    actorUserId: "deleted-admin",
    type: "roleGranted" as const,
  };
  const missingRelation = new Prisma.PrismaClientKnownRequestError("", {
    code: "P2003",
    clientVersion: "7",
  });

  it("keeps the line without naming who did it", async () => {
    db.activityEvent.create.mockRejectedValueOnce(missingRelation);
    await activity.record(promoted);
    expect(db.activityEvent.create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({ userId: "successor", actorUserId: null }),
    });
  });

  it("does not hide any other failure", async () => {
    db.activityEvent.create.mockRejectedValueOnce(new Error("database down"));
    await expect(activity.record(promoted)).rejects.toThrow("database down");
    expect(db.activityEvent.create).toHaveBeenCalledTimes(1);
  });
});

describe("reading a person's history", () => {
  const where = () => db.activityEvent.findMany.mock.calls[0][0].where;

  it("asks for the chapters in scope only", async () => {
    await activity.listForUser("u1", { chapterIds: ["c1"], take: 20 });
    expect(where()).toEqual({
      userId: "u1",
      OR: [{ chapterId: { in: ["c1"] } }],
    });
  });

  it("adds the chapterless events only when asked for them", async () => {
    await activity.listForUser("u1", {
      chapterIds: ["c1"],
      includeGlobal: true,
      take: 20,
    });
    expect(where().OR).toEqual([
      { chapterId: { in: ["c1"] } },
      { chapterId: null },
    ]);
  });
});
