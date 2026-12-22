import { prisma } from "@/lib/prisma";
import { rides } from "@/features/rides";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    ride: { findMany: jest.fn(), findFirst: jest.fn() },
    storedFile: { findUnique: jest.fn() },
  },
}));
jest.mock("@/lib/events", () => ({ transaction: jest.fn() }));

const db = prisma as unknown as {
  ride: { findMany: jest.Mock; findFirst: jest.Mock };
  storedFile: { findUnique: jest.Mock };
};

const NOW = new Date("2026-10-22T12:00:00Z");
const SINCE = new Date("2025-10-22T12:00:00Z");
const HOUR = 3_600_000;

const row = (index: number, seated = 0) => ({
  id: `r${String(index).padStart(4, "0")}`,
  startsAt: new Date(NOW.getTime() + index * HOUR),
  endsAt: new Date(NOW.getTime() + (index + 1) * HOUR),
  capacity: 2,
  chapter: { id: "c1", name: "A", city: "A", timeZone: "Europe/Berlin" },
  photos: [],
  _count: { roster: seated },
});

const serve = (rows: ReturnType<typeof row>[]) =>
  db.ride.findMany.mockImplementation(async ({ where, take }) => {
    const after = where.AND[3].OR?.[1];
    const start = after
      ? rows.findIndex(({ id }) => id === after.id.gt) + 1
      : 0;
    return rows.slice(start, start + take);
  });

beforeEach(() => jest.clearAllMocks());

describe("public events", () => {
  it("selects nothing beyond the public projection", async () => {
    db.ride.findFirst.mockResolvedValue(null);
    await rides.getPublicEventInScope("r1", ["c1"], SINCE, NOW);
    const { select } = db.ride.findFirst.mock.calls[0][0];
    expect(Object.keys(select).sort()).toEqual([
      "_count",
      "capacity",
      "chapter",
      "description",
      "endsAt",
      "id",
      "locationAddress",
      "locationName",
      "photos",
      "startsAt",
      "title",
    ]);
    expect(Object.keys(select.chapter.select).sort()).toEqual([
      "city",
      "id",
      "name",
      "timeZone",
    ]);
    expect(select.photos.select).toEqual({ fileId: true });
    expect(Object.keys(select._count.select)).toEqual(["roster"]);
  });

  it("asks only for announced, uncancelled events of the scope and window", async () => {
    db.ride.findFirst.mockResolvedValue(null);
    await rides.getPublicEventInScope("r1", ["c1"], SINCE, NOW);
    expect(db.ride.findFirst.mock.calls[0][0].where).toEqual({
      id: "r1",
      model: "event",
      announced: true,
      chapterId: { in: ["c1"] },
      OR: [
        { status: "scheduled", endsAt: { gt: NOW } },
        {
          status: { in: ["scheduled", "completed"] },
          endsAt: { lte: NOW, gte: SINCE },
        },
      ],
    });
  });

  it("reads nothing without a chapter", async () => {
    expect(
      await rides.listPublicEvents(
        { chapterIds: [], tense: "upcoming" },
        SINCE,
        NOW,
      ),
    ).toEqual({ events: [], nextCursor: null });
    expect(await rides.getPublicEventInScope("r1", [], SINCE, NOW)).toBeNull();
    expect(db.ride.findMany).not.toHaveBeenCalled();
    expect(db.ride.findFirst).not.toHaveBeenCalled();
  });

  it("treats search wildcards as text", async () => {
    db.ride.findMany.mockResolvedValue([]);
    await rides.listPublicEvents(
      { chapterIds: ["c1"], tense: "past", q: "50%_a\\b" },
      SINCE,
      NOW,
    );
    expect(db.ride.findMany.mock.calls[0][0].where.AND[1].OR[0]).toEqual({
      title: { contains: "50\\%\\_a\\\\b" },
    });
  });

  it("pages through rides with seats without skipping or repeating", async () => {
    const rows = Array.from({ length: 230 }, (_, i) =>
      row(i, i % 7 === 0 ? 1 : 2),
    );
    serve(rows);
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: Awaited<ReturnType<typeof rides.listPublicEvents>> =
        await rides.listPublicEvents(
          {
            chapterIds: ["c1"],
            tense: "upcoming",
            seatsOnly: true,
            limit: 5,
            cursor,
          },
          SINCE,
          NOW,
        );
      seen.push(...page.events.map(({ id }) => id));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual(
      rows.filter((_, i) => i % 7 === 0).map(({ id }) => id),
    );
  });

  it("stops scanning after a bounded number of rides and can go on", async () => {
    serve(Array.from({ length: 1000 }, (_, i) => row(i, 2)));
    const page = await rides.listPublicEvents(
      { chapterIds: ["c1"], tense: "upcoming", seatsOnly: true },
      SINCE,
      NOW,
    );
    expect(db.ride.findMany).toHaveBeenCalledTimes(4);
    expect(page.events).toEqual([]);
    expect(page.nextCursor).toContain("r0399");
  });

  it("buckets a month by the chapter's own calendar", async () => {
    const at = (startsAt: string) => ({
      ...row(1),
      startsAt: new Date(startsAt),
    });
    db.ride.findMany.mockResolvedValue([
      at("2026-10-31T22:30:00Z"),
      at("2026-10-31T23:30:00Z"),
    ]);
    const events = await rides.listPublicEventsInMonth(
      { chapterIds: ["c1"], month: "2026-11" },
      SINCE,
      NOW,
    );
    expect(events.map(({ startsAt }) => startsAt.toISOString())).toEqual([
      "2026-10-31T23:30:00.000Z",
    ]);
  });
});

describe("pastEventPhoto", () => {
  const file = (ride: object) => ({
    id: "f1",
    kind: "ridePhoto",
    ridePhotos: [
      {
        ride: {
          chapterId: "c1",
          model: "event",
          announced: true,
          status: "completed",
          endsAt: new Date("2026-09-01T10:00:00Z"),
          ...ride,
        },
      },
    ],
  });

  it("finds the photo of an ended public event", async () => {
    db.storedFile.findUnique.mockResolvedValue(file({}));
    expect(await rides.pastEventPhoto("f1", SINCE, NOW)).toMatchObject({
      chapterId: "c1",
    });
  });

  it.each([
    ["cancelled", { status: "cancelled" }],
    ["un-announced", { announced: false }],
    ["personal", { model: "functional" }],
    ["older than the window", { endsAt: new Date("2025-10-01T10:00:00Z") }],
    ["not over", { endsAt: new Date("2026-10-23T10:00:00Z") }],
  ])("ignores one that is %s", async (_, ride) => {
    db.storedFile.findUnique.mockResolvedValue(file(ride));
    expect(await rides.pastEventPhoto("f1", SINCE, NOW)).toBeNull();
  });
});
