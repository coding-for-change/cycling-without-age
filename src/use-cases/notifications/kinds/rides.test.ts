import { getEmailStrings } from "@/emails/strings";
import { membership } from "@/features/membership";
import { passengers } from "@/features/passengers";
import { rides } from "@/features/rides";
import type { EventOf } from "@/lib/events/catalog";
import { cyclingRoute } from "@/lib/mapbox";
import {
  rideBookingCancelled,
  rideBookingConfirmed,
  rideCancelled,
  ridePilotAssigned,
  rideRescheduled,
} from "./rides";
import { rideOpened } from "./staffing";

jest.mock("@/features/membership", () => ({
  membership: { listChapterAdmins: jest.fn() },
}));
jest.mock("@/features/rides", () => ({
  ...jest.requireActual("@/features/rides/schemas"),
  rides: {
    getRideFacts: jest.fn(),
    getOpenRideForPilot: jest.fn(),
    listRideParticipants: jest.fn(),
    bookingToAnswer: jest.fn(async () => null),
  },
}));
jest.mock("@/features/passengers", () => ({
  passengers: { getPassenger: jest.fn() },
}));
jest.mock("@/lib/mapbox", () => ({ cyclingRoute: jest.fn() }));
jest.mock("@/features/profile", () => ({
  profile: { getProfile: jest.fn().mockResolvedValue({ name: "Anke" }) },
}));

const CHAPTER = "chapter-muenchen";
const scope = { rideId: "ride-1", chapterId: CHAPTER };

beforeAll(() => {
  jest.useFakeTimers({
    now: new Date("2026-10-20T08:00:00Z"),
    doNotFake: ["nextTick", "setImmediate", "queueMicrotask"],
  });
});
afterAll(() => jest.useRealTimers());

beforeEach(() => {
  jest.clearAllMocks();
  (rides.listRideParticipants as jest.Mock).mockResolvedValue({
    chapterId: CHAPTER,
    pilotUserIds: ["pilot-1", "pilot-2"],
    riderAccountUserIds: ["carer-1", "rider-1"],
    ownSeatUserIds: ["rider-1"],
  });
  (membership.listChapterAdmins as jest.Mock).mockResolvedValue([
    { userId: "admin-1" },
    { userId: "pilot-1" },
  ]);
  (passengers.getPassenger as jest.Mock).mockResolvedValue({
    id: "passenger-1",
    firstName: "Erna",
    lastName: "Huber",
    managedByUserId: "carer-1",
    userId: "rider-1",
  });
  (rides.getRideFacts as jest.Mock).mockResolvedValue({
    title: null,
    model: "functional",
    destinationName: "Dr. Weber",
    startsAt: new Date("2026-10-27T09:00:00Z"),
    endsAt: new Date("2026-10-27T10:30:00Z"),
    locationName: "Sonnenhof",
    chapter: { name: "München", timeZone: "Europe/Berlin" },
  });
});

describe("who hears about a ride", () => {
  // Report 14: everyone the ride concerned, once, except whoever cancelled it.
  it("tells pilots, riders' accounts and admins of a cancellation, minus the actor", async () => {
    const event: EventOf<"ride.cancelled"> = {
      type: "ride.cancelled",
      alreadyOver: false,
      ...scope,
      actorUserId: "admin-1",
      reasonCode: "weather",
      pair: null,
    };
    expect((await rideCancelled.recipients(event)).sort()).toEqual([
      "carer-1",
      "pilot-1",
      "pilot-2",
      "rider-1",
    ]);
  });

  it("tells only the people on the ride about a new time", async () => {
    const event: EventOf<"ride.rescheduled"> = {
      type: "ride.rescheduled",
      ...scope,
      actorUserId: "admin-1",
      changes: ["time"],
      pair: null,
    };
    expect(await rideRescheduled.recipients(event)).not.toContain("admin-1");
  });

  it("tells the pilot an admin assigned; a pilot who signed up hears it worked, and so do the riders' accounts", async () => {
    const base = { type: "ride.pilotAssigned" as const, ...scope };
    expect(
      await ridePilotAssigned.recipients({
        ...base,
        actorUserId: "admin-1",
        userId: "pilot-1",
        self: false,
        pair: null,
      }),
    ).toEqual(["pilot-1"]);
    expect(
      await ridePilotAssigned.recipients({
        ...base,
        actorUserId: "pilot-1",
        userId: "pilot-1",
        self: true,
        pair: null,
      }),
    ).toEqual([
      "pilot-1",
      { userId: "carer-1", audience: "caretaker" },
      { userId: "rider-1", audience: "own" },
    ]);
  });

  it("tells nobody that someone was put on or taken off a ride already over", async () => {
    (rides.getRideFacts as jest.Mock).mockResolvedValue({
      title: null,
      model: "pleasure",
      destinationName: null,
      startsAt: new Date("2026-10-12T08:00:00Z"),
      endsAt: new Date("2026-10-12T10:00:00Z"),
      locationName: "Sonnenhof",
      chapter: { name: "München", timeZone: "Europe/Berlin" },
    });
    const assigned = {
      type: "ride.pilotAssigned" as const,
      ...scope,
      actorUserId: "admin-1",
      userId: "pilot-1",
      pair: null,
    };
    const rider = {
      ...scope,
      actorUserId: "admin-1",
      passengerId: "passenger-1",
      pair: null,
      requestId: null,
    };
    expect(
      await ridePilotAssigned.recipients({ ...assigned, self: false }),
    ).toEqual([]);
    expect(
      await ridePilotAssigned.recipients({
        ...assigned,
        actorUserId: "pilot-1",
        self: true,
      }),
    ).toEqual([]);
    expect(
      await rideBookingConfirmed.recipients({
        type: "ride.riderBooked",
        ...rider,
      }),
    ).toEqual([]);
    expect(
      await rideBookingCancelled.recipients({
        type: "ride.riderRemoved",
        ...rider,
        actorUserId: "carer-1",
        self: true,
        rosterNowEmpty: false,
      }),
    ).toEqual([]);
  });

  // Story 24b: one event, two readers — the pilot and the riders' side.
  it("writes each row of a sign-up for its reader", async () => {
    const event: EventOf<"ride.pilotAssigned"> = {
      type: "ride.pilotAssigned",
      ...scope,
      actorUserId: "pilot-1",
      userId: "pilot-1",
      self: true,
      pair: null,
    };
    const params = ridePilotAssigned.payload.parse(
      await ridePilotAssigned.params(event),
    );
    const strings = getEmailStrings("en");
    const forPilot = ridePilotAssigned.forRecipient!(params, "pilot-1");
    const read = (audience: "own" | "caretaker") =>
      ridePilotAssigned.message(
        ridePilotAssigned.forRecipient!(
          { ...params, audience, pilotName: "Anke" },
          "someone",
        ),
        strings,
        "en",
      );
    expect(forPilot.audience).toBe("pilot");
    expect(read("own").subject).toContain("Anke pilots your ride");
    expect(read("own").footer).toContain("because you ride with");
    expect(read("caretaker").subject).toContain("your rider's ride");
    expect(read("caretaker").footer).toContain("look after a rider");
    expect(ridePilotAssigned.message(forPilot, strings, "en").heading).toBe(
      strings.rideSignedUp.heading,
    );
  });

  it("tells the riders of both legs once when a pilot takes a round trip", async () => {
    (rides.listRideParticipants as jest.Mock).mockImplementation((rideId) =>
      Promise.resolve({
        chapterId: "chapter-1",
        pilotUserIds: [],
        riderAccountUserIds:
          rideId === "ride-1" ? ["carer-1"] : ["carer-1", "carer-2"],
        ownSeatUserIds: [],
      }),
    );
    const event: EventOf<"ride.pilotAssigned"> = {
      type: "ride.pilotAssigned",
      ...scope,
      actorUserId: "pilot-1",
      userId: "pilot-1",
      self: true,
      pair: { role: "lead", otherRideId: "ride-2" },
    };
    expect(await ridePilotAssigned.recipients(event)).toEqual([
      "pilot-1",
      { userId: "carer-1", audience: "caretaker" },
      { userId: "carer-2", audience: "caretaker" },
    ]);
    expect(
      await ridePilotAssigned.recipients({
        ...event,
        rideId: "ride-2",
        pair: { role: "follow", otherRideId: "ride-1" },
      }),
    ).toEqual([]);
    const params = ridePilotAssigned.payload.parse(
      await ridePilotAssigned.params(event),
    );
    const strings = getEmailStrings("en");
    expect(
      ridePilotAssigned.message(
        {
          ...params,
          audience: "caretaker",
          pilotName: "Anke",
        },
        strings,
        "en",
      ).body,
    ).toContain("and the way back");
  });

  it("keeps an admin's assignment addressed to the pilot alone", async () => {
    const params = ridePilotAssigned.payload.parse(
      await ridePilotAssigned.params({
        type: "ride.pilotAssigned",
        ...scope,
        actorUserId: "admin-1",
        userId: "pilot-1",
        self: false,
        pair: null,
      }),
    );
    expect(ridePilotAssigned.forRecipient!(params, "pilot-1").audience).toBe(
      "pilot",
    );
  });

  it("tells both the rider and whoever manages them about a booking", async () => {
    expect(
      await rideBookingConfirmed.recipients({
        type: "ride.riderBooked",
        ...scope,
        actorUserId: "admin-1",
        passengerId: "passenger-1",
        pair: null,
        requestId: null,
      }),
    ).toEqual([
      { userId: "carer-1", audience: "caretaker" },
      { userId: "rider-1", audience: "own" },
    ]);
  });

  // Whether a country admin or a superadmin did it, an admin removal is no news.
  it("tells the admins when a rider's own account gives the seat up, and only then", async () => {
    const event = (
      self: boolean,
      rosterNowEmpty = false,
    ): EventOf<"ride.riderRemoved"> => ({
      type: "ride.riderRemoved",
      ...scope,
      actorUserId: self ? "carer-1" : "country-admin",
      passengerId: "passenger-1",
      self,
      rosterNowEmpty,
      pair: null,
    });
    expect(await rideBookingCancelled.recipients(event(false))).toEqual([]);
    expect(await rideBookingCancelled.recipients(event(true))).toEqual([
      "admin-1",
      "pilot-1",
    ]);
  });

  // 5B-b: when nobody is left, the other admins hear it whoever removed them.
  it("tells the other admins when the last rider is taken off", async () => {
    expect(
      await rideBookingCancelled.recipients({
        type: "ride.riderRemoved",
        ...scope,
        actorUserId: "admin-1",
        passengerId: "passenger-1",
        self: false,
        rosterNowEmpty: true,
        pair: null,
      }),
    ).toEqual(["pilot-1"]);
  });

  describe("a round trip", () => {
    const lead = { role: "lead" as const, otherRideId: "ride-2" };
    const follow = { role: "follow" as const, otherRideId: "ride-1" };
    const cancelled = (
      pair: typeof lead | typeof follow,
    ): EventOf<"ride.cancelled"> => ({
      type: "ride.cancelled",
      alreadyOver: false,
      ...scope,
      actorUserId: "admin-1",
      reasonCode: "weather",
      pair,
    });

    it("is one message, from the way there", async () => {
      expect(await rideCancelled.recipients(cancelled(follow))).toEqual([]);
      expect(
        await rideBookingConfirmed.recipients({
          type: "ride.riderBooked",
          ...scope,
          actorUserId: "admin-1",
          passengerId: "passenger-1",
          pair: follow,
          requestId: null,
        }),
      ).toEqual([]);
      expect(
        await rideOpened.recipients({
          type: "ride.opened",
          ...scope,
          actorUserId: "admin-1",
          pair: follow,
          exceptUserId: null,
        }),
      ).toEqual([]);
    });

    // A pilot booked only on the way back still hears it was cancelled.
    it("reaches everyone on either leg", async () => {
      (rides.listRideParticipants as jest.Mock).mockImplementation(
        async (rideId: string) => ({
          chapterId: CHAPTER,
          pilotUserIds: rideId === "ride-2" ? ["pilot-back"] : ["pilot-1"],
          riderAccountUserIds: ["carer-1"],
        }),
      );
      expect((await rideCancelled.recipients(cancelled(lead))).sort()).toEqual([
        "carer-1",
        "pilot-1",
        "pilot-back",
      ]);
    });
  });
});

describe("a booking read by the rider and by whoever looks after them", () => {
  const booked: EventOf<"ride.riderBooked"> = {
    type: "ride.riderBooked",
    ...scope,
    actorUserId: "admin-1",
    passengerId: "passenger-1",
    pair: null,
    requestId: null,
  };
  const read = async (audience: "own" | "caretaker") =>
    rideBookingConfirmed.message(
      {
        ...(await rideBookingConfirmed.hydrate!(
          rideBookingConfirmed.payload.parse(
            await rideBookingConfirmed.params(booked),
          ),
        )),
        audience,
      },
      getEmailStrings("en"),
      "en",
    );

  it("speaks to the rider as the one who rides", async () => {
    const message = await read("own");
    expect(message.subject).toMatch(/^You're booked/);
    expect(message.body).toMatch(/^You're booked/);
    expect(message.footer).toContain("because you ride with");
  });

  it("speaks to the caretaker about their rider", async () => {
    const message = await read("caretaker");
    expect(message.subject).toContain("Erna Huber");
    expect(message.footer).toContain("because you look after a rider");
  });

  it("asks for an answer only when the booking waits for one", async () => {
    expect((await read("own")).answer).toBeNull();
    (rides.bookingToAnswer as jest.Mock).mockResolvedValue("entry-1");
    expect((await read("own")).answer).toEqual({
      entryId: "entry-1",
      prompt: expect.stringMatching(/^Can you come\?/),
      accept: "Accept",
      decline: "Decline",
    });
    expect((await read("caretaker")).answer?.prompt).toMatch(
      /^Can Erna Huber come\?/,
    );
    (rides.bookingToAnswer as jest.Mock).mockResolvedValue(null);
  });

  it("reads someone's own seat as theirs even when they also book for others", async () => {
    (passengers.getPassenger as jest.Mock).mockResolvedValue({
      id: "passenger-1",
      firstName: "Erna",
      lastName: "Huber",
      managedByUserId: "both-1",
      userId: "both-1",
    });
    expect(await rideBookingConfirmed.recipients(booked)).toEqual([
      { userId: "both-1", audience: "own" },
    ]);
    (passengers.getPassenger as jest.Mock).mockResolvedValue({
      id: "passenger-2",
      firstName: "Walter",
      lastName: "Huber",
      managedByUserId: "both-1",
      userId: null,
    });
    expect(await rideBookingConfirmed.recipients(booked)).toEqual([
      { userId: "both-1", audience: "caretaker" },
    ]);
  });
});

describe("how far a pilot would ride", () => {
  const home = { latitude: 48.1, longitude: 11.5 };
  const doctor = { latitude: 48.2, longitude: 11.6 };
  const there = {
    ...home,
    destinationLatitude: doctor.latitude,
    destinationLongitude: doctor.longitude,
  };
  const back = {
    ...doctor,
    destinationLatitude: home.latitude,
    destinationLongitude: home.longitude,
  };
  const facts = {
    title: null,
    model: "functional",
    destinationName: "Dr. Weber",
    startsAt: new Date("2026-10-27T09:00:00Z"),
    endsAt: new Date("2026-10-27T10:30:00Z"),
    locationName: "Sonnenhof",
    chapter: { name: "München", timeZone: "Europe/Berlin" },
    ...there,
    returnLeg: { id: "ride-2", ...back },
    returnLegOf: null,
  };
  const opened = (
    pair: EventOf<"ride.opened">["pair"],
  ): EventOf<"ride.opened"> => ({
    type: "ride.opened",
    ...scope,
    actorUserId: "admin-1",
    exceptUserId: null,
    pair,
  });
  const bodyOf = async (pair: EventOf<"ride.opened">["pair"]) =>
    rideOpened.message(
      rideOpened.payload.parse(await rideOpened.params(opened(pair))),
      getEmailStrings("en"),
      "en",
    ).body;

  beforeEach(() => {
    (rides.getRideFacts as jest.Mock).mockResolvedValue(facts);
    (cyclingRoute as jest.Mock).mockResolvedValue({
      path: [],
      distanceM: 14_000,
      durationSec: 2_400,
    });
  });

  it("names the total, each way and the riding time of a round trip", async () => {
    expect(await bodyOf({ role: "lead", otherRideId: "ride-2" })).toContain(
      "It's 28 km in total, 14 km each way, about 2 hr of riding.",
    );
    expect(cyclingRoute).toHaveBeenCalledTimes(1);
  });

  it("counts the way back when only this leg was opened again but both need a pilot", async () => {
    (rides.getOpenRideForPilot as jest.Mock).mockResolvedValue({
      id: "ride-2",
    });
    expect(await bodyOf(null)).toContain("28 km in total, 14 km each way");
    expect(rides.getOpenRideForPilot).toHaveBeenCalledWith("ride-2", [CHAPTER]);
  });

  it("names one figure when only this leg needs a pilot", async () => {
    (rides.getOpenRideForPilot as jest.Mock).mockResolvedValue(null);
    expect(await bodyOf(null)).toContain("The route is 14 km, about 1 hr");
  });

  it("tells a pilot who is put on the ride, or signs up, the same", async () => {
    for (const self of [true, false]) {
      const event: EventOf<"ride.pilotAssigned"> = {
        type: "ride.pilotAssigned",
        ...scope,
        actorUserId: self ? "pilot-1" : "admin-1",
        userId: "pilot-1",
        self,
        pair: { role: "lead", otherRideId: "ride-2" },
      };
      const params = ridePilotAssigned.payload.parse(
        await ridePilotAssigned.params(event),
      );
      const read = (audience: "pilot" | "own") =>
        ridePilotAssigned.message(
          { ...params, audience },
          getEmailStrings("en"),
          "en",
        ).body;
      expect(read("pilot")).toContain("28 km in total");
      expect(read("own")).not.toContain("28 km");
    }
  });

  it.each([
    ["finds no route", () => Promise.resolve(null)],
    ["fails", () => Promise.reject(new Error("timeout"))],
  ])("still sends the message when the lookup %s", async (_, lookUp) => {
    (cyclingRoute as jest.Mock).mockImplementation(lookUp);
    const body = await bodyOf(null);
    expect(body).toContain("München is looking for a pilot");
    expect(body).not.toContain("km");
  });
});

describe("what a ride message says", () => {
  it("names the new destination, not the start, when only the destination moved", async () => {
    const event: EventOf<"ride.rescheduled"> = {
      type: "ride.rescheduled",
      ...scope,
      actorUserId: "admin-1",
      changes: ["destination"],
      pair: null,
    };
    const params = rideRescheduled.payload.parse(
      await rideRescheduled.params(event),
    );
    const { body } = rideRescheduled.message(
      params,
      getEmailStrings("en"),
      "en",
    );
    expect(body).toContain("Dr. Weber");
    expect(body).not.toContain("now starts");
  });

  // 09:00 UTC is 10:00 in Munich in late October; the reader is elsewhere.
  it("writes the time on the chapter's clock", async () => {
    const event: EventOf<"ride.cancelled"> = {
      type: "ride.cancelled",
      alreadyOver: false,
      ...scope,
      actorUserId: "admin-1",
      reasonCode: "weather",
      pair: null,
    };
    const params = rideCancelled.payload.parse(
      await rideCancelled.params(event),
    );
    const message = rideCancelled.message(params, getEmailStrings("en"), "en");
    expect(message.body).toContain("10:00");
    expect(message.body).toContain("Sonnenhof");
    expect(message.body).toContain("the weather");
  });

  it("links a cancellation to the reader's own page through /rides", () => {
    expect(
      rideCancelled.href({
        type: "ride.cancelled",
        alreadyOver: false,
        ...scope,
        actorUserId: null,
        reasonCode: "other",
        pair: null,
      }),
    ).toBe("/rides/ride-1");
  });
});

/**
 * A notification can sit in a bell for months. It keeps the rider's id, not
 * their name, so deleting the rider leaves no name behind in anyone's inbox.
 */
describe("names in stored notifications", () => {
  const booked: EventOf<"ride.riderBooked"> = {
    type: "ride.riderBooked",
    ...scope,
    actorUserId: "admin-1",
    passengerId: "passenger-1",
    pair: null,
    requestId: null,
  };

  it("stores the rider's id and no name", async () => {
    const stored = rideBookingConfirmed.payload.parse(
      await rideBookingConfirmed.params(booked),
    );
    expect(stored.riderId).toBe("passenger-1");
    expect(JSON.stringify(stored)).not.toContain("Erna");
  });

  it("names the rider when the message is written", async () => {
    const stored = rideBookingConfirmed.payload.parse(
      await rideBookingConfirmed.params(booked),
    );
    const message = rideBookingConfirmed.message(
      await rideBookingConfirmed.hydrate!(stored),
      getEmailStrings("en"),
      "en",
    );
    expect(message.subject).toContain("Erna Huber");
  });

  it("forgets a rider who was deleted", async () => {
    const stored = rideBookingConfirmed.payload.parse(
      await rideBookingConfirmed.params(booked),
    );
    (passengers.getPassenger as jest.Mock).mockResolvedValue(null);
    const message = rideBookingConfirmed.message(
      await rideBookingConfirmed.hydrate!(stored),
      getEmailStrings("en"),
      "en",
    );
    expect(message.subject).not.toContain("Erna");
  });

  it("stores the admin who assigned a pilot as an id too", async () => {
    const stored = ridePilotAssigned.payload.parse(
      await ridePilotAssigned.params({
        type: "ride.pilotAssigned",
        ...scope,
        actorUserId: "admin-1",
        userId: "pilot-1",
        self: false,
        pair: null,
      }),
    );
    expect(stored.actorUserId).toBe("admin-1");
    expect(stored.actorName).toBeUndefined();
    expect((await ridePilotAssigned.hydrate!(stored)).actorName).toBe("Anke");
  });
});

// Deleted before the worker got to it: no notification about a ride that is gone.
it("tells nobody about a ride that no longer exists", async () => {
  (rides.getRideFacts as jest.Mock).mockResolvedValue(null);
  expect(
    await ridePilotAssigned.recipients({
      type: "ride.pilotAssigned",
      ...scope,
      actorUserId: "admin-1",
      userId: "pilot-1",
      self: false,
      pair: null,
    }),
  ).toEqual([]);
  expect(
    await rideBookingConfirmed.recipients({
      type: "ride.riderBooked",
      ...scope,
      actorUserId: "admin-1",
      passengerId: "passenger-1",
      pair: null,
      requestId: null,
    }),
  ).toEqual([]);
});

it("writes English times the way the chapter reads them, not as 2:00 PM", async () => {
  const event: EventOf<"ride.cancelled"> = {
    type: "ride.cancelled",
    alreadyOver: false,
    ...scope,
    actorUserId: "admin-1",
    reasonCode: "weather",
    pair: null,
  };
  const params = rideCancelled.payload.parse(await rideCancelled.params(event));
  const { body } = rideCancelled.message(params, getEmailStrings("en"), "en");
  expect(body).toContain("10:00");
  expect(body).not.toMatch(/AM|PM/);
});

it("tells nobody when a ride that already took place is taken back", async () => {
  expect(
    await rideCancelled.recipients({
      type: "ride.cancelled",
      alreadyOver: true,
      ...scope,
      actorUserId: "admin-1",
      reasonCode: "other",
      pair: null,
    }),
  ).toEqual([]);
});

// The way back's lookup failing must not stop the way there's people hearing.
it("still tells the way there's people when the way back cannot be looked up", async () => {
  (rides.listRideParticipants as jest.Mock).mockImplementation(
    async (rideId: string) => {
      if (rideId === "ride-2") throw new Error("connection reset");
      return {
        chapterId: CHAPTER,
        pilotUserIds: ["pilot-1"],
        riderAccountUserIds: ["carer-1"],
      };
    },
  );
  expect(
    (
      await rideCancelled.recipients({
        type: "ride.cancelled",
        alreadyOver: false,
        ...scope,
        actorUserId: "admin-1",
        reasonCode: "weather",
        pair: { role: "lead", otherRideId: "ride-2" },
      })
    ).sort(),
  ).toEqual(["carer-1", "pilot-1"]);
});
