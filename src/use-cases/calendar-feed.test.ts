import { calendarFeeds } from "@/features/calendar-feeds";
import { membership } from "@/features/membership";
import { passengers } from "@/features/passengers";
import { rides } from "@/features/rides";
import { renderCalendarFeed } from "./calendar-feed";

jest.mock("@/features/calendar-feeds", () => ({
  calendarFeeds: { openFeed: jest.fn(), recordFetch: jest.fn() },
}));
jest.mock("@/features/membership", () => ({
  membership: { listMembershipsOfUser: jest.fn() },
}));
jest.mock("@/features/passengers", () => ({
  passengers: {
    listPassengersManagedBy: jest.fn(),
    getOwnPassenger: jest.fn(),
  },
}));
jest.mock("@/features/rides", () => ({
  rides: { listRidesForCalendarFeed: jest.fn() },
}));
jest.mock("@/lib/app-url", () => ({ APP_URL: "https://cwa.example" }));
jest.mock("@/lib/observability/logger", () => ({
  logger: { warn: jest.fn() },
}));

const openFeed = calendarFeeds.openFeed as jest.Mock;
const recordFetch = calendarFeeds.recordFetch as jest.Mock;
const managedBy = passengers.listPassengersManagedBy as jest.Mock;
const ownPassenger = passengers.getOwnPassenger as jest.Mock;
const memberships = membership.listMembershipsOfUser as jest.Mock;
const feedRides = rides.listRidesForCalendarFeed as jest.Mock;

const NOW = new Date("2026-09-23T10:00:00Z");

const ride = (over: Record<string, unknown> = {}) => ({
  id: "ride-1",
  chapterId: "chapter-muenchen",
  model: "event",
  announced: true,
  status: "scheduled",
  startsAt: new Date("2026-10-03T08:00:00Z"),
  endsAt: new Date("2026-10-03T09:30:00Z"),
  updatedAt: new Date("2026-09-20T12:00:00Z"),
  locationName: "Seniorenheim Sonnenhof",
  locationAddress: "Hauptstraße 1, München",
  chapter: {
    name: "CWA München",
    careHomeName: "Haus Abendrot",
    address: "Ringstraße 9, München",
  },
  assignments: [],
  ...over,
});

const SELF = { id: "passenger-1", userId: "user-1" };
const ERNA = { id: "passenger-2", userId: null };

const lines = (ics: string | null) =>
  (ics ?? "").replace(/\r\n /g, "").split("\r\n");

beforeEach(() => {
  jest.clearAllMocks();
  openFeed.mockResolvedValue({ id: "feed-1", userId: "user-1", locale: "en" });
  recordFetch.mockResolvedValue(undefined);
  managedBy.mockResolvedValue([SELF]);
  ownPassenger.mockResolvedValue(SELF);
  memberships.mockResolvedValue([
    { chapterId: "chapter-muenchen", roles: ["pilot"] },
    { chapterId: "chapter-hamburg", roles: ["passenger"] },
  ]);
  feedRides.mockResolvedValue([ride()]);
});

describe("renderCalendarFeed", () => {
  it("opens nothing, and reads nothing, for an address that opens nothing", async () => {
    openFeed.mockResolvedValue(null);
    expect(await renderCalendarFeed("nope", NOW)).toBeNull();
    expect(managedBy).not.toHaveBeenCalled();
    expect(memberships).not.toHaveBeenCalled();
    expect(feedRides).not.toHaveBeenCalled();
    expect(recordFetch).not.toHaveBeenCalled();
  });

  it("asks for the reader's own rides and the riders they manage", async () => {
    await renderCalendarFeed("token", NOW);
    expect(managedBy).toHaveBeenCalledWith("user-1");
    expect(feedRides).toHaveBeenCalledWith(
      "user-1",
      {
        pilotChapterIds: ["chapter-muenchen"],
        passengerIds: ["passenger-1"],
      },
      new Date("2026-06-25T10:00:00Z"),
      new Date("2027-10-28T10:00:00Z"),
      NOW,
    );
    expect(recordFetch).toHaveBeenCalledWith("feed-1", NOW);
  });

  it("writes an event with a neutral title, its time, its place and a link", async () => {
    const out = lines(await renderCalendarFeed("token", NOW));
    expect(out).toContain("UID:ride-ride-1@cwa.example");
    expect(out).toContain("SUMMARY:Cycling Without Age ride");
    expect(out).toContain("DTSTART:20261003T080000Z");
    expect(out).toContain("DTEND:20261003T093000Z");
    expect(out).toContain(
      "LOCATION:Seniorenheim Sonnenhof\\, Hauptstraße 1\\, München",
    );
    expect(out).toContain(
      "DESCRIPTION:Meeting point and details in the app: https://cwa.example/passenger/rides/ride-1",
    );
    expect(out).toContain("URL:https://cwa.example/passenger/rides/ride-1");
    expect(out).toContain("STATUS:CONFIRMED");
  });

  it.each([
    { model: "pleasure", announced: false },
    { model: "functional", announced: false },
    { model: "pleasure", announced: true },
    { model: "event", announced: false },
  ])(
    "shows the chapter's place for a ride that may start at a rider's home: $model, announced $announced",
    async (kind) => {
      feedRides.mockResolvedValue([
        ride({
          ...kind,
          locationName: "Lindenweg 4",
          locationAddress: "Lindenweg 4, 80331 München",
        }),
      ]);
      const ics = await renderCalendarFeed("token", NOW);
      expect(ics).not.toContain("Lindenweg");
      expect(lines(ics)).toContain(
        "LOCATION:Haus Abendrot\\, Ringstraße 9\\, München",
      );
    },
  );

  it("falls back to the chapter's name when it has no address", async () => {
    feedRides.mockResolvedValue([
      ride({
        model: "pleasure",
        chapter: { name: "CWA München", careHomeName: null, address: null },
      }),
    ]);
    const out = lines(await renderCalendarFeed("token", NOW));
    expect(out).toContain("LOCATION:CWA München");
  });

  it("shows the chapter's place for an announced event without one", async () => {
    feedRides.mockResolvedValue([
      ride({ locationName: null, locationAddress: null }),
    ]);
    const out = lines(await renderCalendarFeed("token", NOW));
    expect(out).toContain("LOCATION:Haus Abendrot\\, Ringstraße 9\\, München");
  });

  it("links a pilot to their side of the ride", async () => {
    feedRides.mockResolvedValue([ride({ assignments: [{ role: "pilot" }] })]);
    const out = lines(await renderCalendarFeed("token", NOW));
    expect(out).toContain("SUMMARY:Cycling Without Age ride");
    expect(out).toContain("URL:https://cwa.example/pilot/rides/ride-1");
  });

  // Rides a removed pilot still has an assignment on only reach the feed
  // through a rider they manage — and then they are not the pilot.
  it("does not link to the pilot side once they have left the chapter", async () => {
    memberships.mockResolvedValue([
      { chapterId: "chapter-hamburg", roles: ["pilot"] },
    ]);
    feedRides.mockResolvedValue([ride({ assignments: [{ role: "pilot" }] })]);
    const out = lines(await renderCalendarFeed("token", NOW));
    expect(out).toContain("URL:https://cwa.example/passenger/rides/ride-1");
  });

  // `/pilot` turns away anyone without the pilot role, assignments or not.
  it("stops showing piloted rides once the pilot role is taken away", async () => {
    memberships.mockResolvedValue([
      { chapterId: "chapter-muenchen", roles: ["passenger"] },
    ]);
    await renderCalendarFeed("token", NOW);
    expect(feedRides).toHaveBeenCalledWith(
      "user-1",
      { pilotChapterIds: [], passengerIds: ["passenger-1"] },
      expect.any(Date),
      expect.any(Date),
      NOW,
    );
  });

  it("keeps a cancelled ride on the calendar, marked as cancelled", async () => {
    feedRides.mockResolvedValue([ride({ status: "cancelled" })]);
    const out = lines(await renderCalendarFeed("token", NOW));
    expect(out).toContain("SUMMARY:Cancelled: Cycling Without Age ride");
    expect(out).toContain("STATUS:CANCELLED");
  });

  it("speaks the reader's language, not the server's", async () => {
    openFeed.mockResolvedValue({
      id: "feed-1",
      userId: "user-1",
      locale: "de",
    });
    const out = lines(await renderCalendarFeed("token", NOW));
    expect(out).toContain("X-WR-CALNAME:Radeln ohne Alter");
    expect(out).toContain("SUMMARY:Fahrt mit Radeln ohne Alter");
  });

  // "Last picked up" is a courtesy to the reader; it must never cost them the feed.
  it("still serves the rides when recording the fetch fails", async () => {
    recordFetch.mockRejectedValue(new Error("Lock wait timeout exceeded"));
    const out = lines(await renderCalendarFeed("token", NOW));
    expect(out).toContain("SUMMARY:Cycling Without Age ride");
  });

  it("is still a valid, empty calendar when there is nothing to ride", async () => {
    feedRides.mockResolvedValue([]);
    const out = lines(await renderCalendarFeed("token", NOW));
    expect(out[0]).toBe("BEGIN:VCALENDAR");
    expect(out).not.toContain("BEGIN:VEVENT");
  });
});

describe("renderCalendarFeed for a caretaker", () => {
  it("asks for their own rider even when someone else manages it", async () => {
    managedBy.mockResolvedValue([ERNA]);
    await renderCalendarFeed("token", NOW);
    expect(feedRides.mock.calls[0][1].passengerIds).toEqual([
      "passenger-2",
      "passenger-1",
    ]);
  });

  it("asks for each rider once", async () => {
    managedBy.mockResolvedValue([SELF, ERNA]);
    await renderCalendarFeed("token", NOW);
    expect(feedRides.mock.calls[0][1].passengerIds).toEqual([
      "passenger-1",
      "passenger-2",
    ]);
  });
});
