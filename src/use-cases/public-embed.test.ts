import { chapters } from "@/features/chapters";
import { embeds } from "@/features/embeds";
import { rides } from "@/features/rides";
import {
  embedPastSince,
  getEmbedEvent,
  getPublicEmbed,
  listEmbedEvents,
  listEmbedMonth,
} from "./public-embed";

jest.mock("next/cache", () => ({ cacheLife: jest.fn(), cacheTag: jest.fn() }));
jest.mock("@/features/embeds/facade", () => ({ getEmbed: jest.fn() }));
jest.mock("@/features/rides/facade", () => ({
  listPublicEvents: jest.fn(),
  listPublicEventsInMonth: jest.fn(),
  getPublicEventInScope: jest.fn(),
  seatsLeft: (ride: { capacity: number; _count: { roster: number } }) =>
    ride.capacity - ride._count.roster,
}));
jest.mock("@/features/chapters", () => ({
  chapters: { listChapters: jest.fn(), getChapters: jest.fn() },
}));

const EMBED = "embedabcdefgh";
const HOUR = 3_600_000;
const chapter = (id: string, timeZone = "Europe/Berlin") => ({
  id,
  name: id,
  city: id,
  timeZone,
  latitude: 1,
});
const embed = (over = {}) => ({
  id: EMBED,
  name: "Site",
  scope: "country",
  countryId: "de",
  chapterId: null,
  locale: null,
  layout: "list",
  showPastPhotos: false,
  country: { name: "Germany" },
  chapter: null,
  ...over,
});
const row = (hoursFromNow: number, id = "r1") => ({
  id,
  title: null,
  description: null,
  startsAt: new Date(Date.now() + hoursFromNow * HOUR),
  endsAt: new Date(Date.now() + (hoursFromNow + 1) * HOUR),
  locationName: null,
  locationAddress: null,
  capacity: 3,
  chapter: chapter("c1"),
  photos: [{ fileId: "f1" }],
  _count: { roster: 1 },
});

const getEmbed = jest.mocked(embeds.getEmbed);
const list = jest.mocked(rides.listPublicEvents);
const month = jest.mocked(rides.listPublicEventsInMonth);
const inScope = jest.mocked(rides.getPublicEventInScope);

beforeEach(() => {
  jest.clearAllMocks();
  getEmbed.mockResolvedValue(embed() as never);
  list.mockResolvedValue({ events: [], nextCursor: null });
  month.mockResolvedValue([]);
  inScope.mockResolvedValue(null);
  (chapters.listChapters as jest.Mock).mockResolvedValue([
    chapter("c1"),
    chapter("c2", "Europe/Zagreb"),
  ]);
});

describe("public embed", () => {
  it("resolves a country to its chapters and leaks no other column", async () => {
    expect(await getPublicEmbed(EMBED)).toEqual({
      id: EMBED,
      name: "Site",
      locale: null,
      layout: "list",
      scope: "country",
      place: "Germany",
      chapters: [
        { id: "c1", name: "c1", city: "c1", timeZone: "Europe/Berlin" },
        { id: "c2", name: "c2", city: "c2", timeZone: "Europe/Zagreb" },
      ],
      spansTimeZones: true,
    });
  });

  it("returns null for an unknown or malformed embed", async () => {
    getEmbed.mockResolvedValue(null);
    expect(await getPublicEmbed(EMBED)).toBeNull();
    expect(await getPublicEmbed("../x")).toBeNull();
    expect(getEmbed).toHaveBeenCalledTimes(1);
  });

  it("never widens the scope for a foreign chapter", async () => {
    await listEmbedEvents(EMBED, {
      tense: "upcoming",
      chapterId: "elsewhere",
      seatsOnly: false,
    });
    expect(list.mock.calls[0][0].chapterIds).toEqual([]);
  });

  it("looks a ride up only within the embed's chapters", async () => {
    expect(await getEmbedEvent(EMBED, "r-elsewhere")).toBeNull();
    expect(inScope.mock.calls[0].slice(0, 2)).toEqual([
      "r-elsewhere",
      ["c1", "c2"],
    ]);
    expect(await getEmbedEvent(EMBED, "a b")).toBeNull();
    expect(inScope).toHaveBeenCalledTimes(1);
  });

  it("ignores input it cannot read", async () => {
    await listEmbedEvents(EMBED, {
      q: { $gt: "" },
      tense: "all",
      month: "2026-13",
      seatsOnly: "yes",
      cursor: "999999999999999.x",
      limit: 9999,
    } as never);
    expect(list.mock.calls[0][0]).toEqual({
      chapterIds: ["c1", "c2"],
      q: undefined,
      tense: "upcoming",
      month: undefined,
      seatsOnly: false,
      cursor: null,
      limit: 12,
    });
    expect(
      await listEmbedMonth(EMBED, {
        tense: "upcoming",
        seatsOnly: false,
        month: "nope",
      }),
    ).toEqual({ events: [] });
  });

  it("drops a ride that ended since the list was read", async () => {
    list.mockResolvedValue({
      events: [row(-3, "over"), row(-0.5, "live"), row(5, "ahead")],
      nextCursor: null,
    } as never);
    const page = await listEmbedEvents(EMBED, {
      tense: "upcoming",
      seatsOnly: false,
    });
    expect(page?.events.map(({ id, phase }) => [id, phase])).toEqual([
      ["live", "live"],
      ["ahead", "upcoming"],
    ]);
    expect(page?.events[1].seatsLeft).toBe(2);
  });

  it.each([
    [false, []],
    [true, ["f1"]],
  ])(
    "shows past photos only when the embed opts in: %s",
    async (showPastPhotos, photoIds) => {
      getEmbed.mockResolvedValue(embed({ showPastPhotos }) as never);
      inScope.mockResolvedValue(row(-3) as never);
      expect(await getEmbedEvent(EMBED, "r1")).toMatchObject({
        phase: "past",
        photoIds,
        seatsLeft: null,
      });
      inScope.mockResolvedValue(row(3) as never);
      expect((await getEmbedEvent(EMBED, "r1"))?.photoIds).toEqual(["f1"]);
    },
  );

  it("looks back twelve months", () => {
    expect(embedPastSince(new Date("2026-12-22T10:00:00Z"))).toEqual(
      new Date("2025-12-22T10:00:00Z"),
    );
  });
});
