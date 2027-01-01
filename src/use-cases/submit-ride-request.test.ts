import { chapters } from "@/features/chapters";
import { DEFAULT_CHAPTER_SETTINGS } from "@/features/chapters/schemas";
import { fleet } from "@/features/fleet";
import { membership } from "@/features/membership";
import { passengers } from "@/features/passengers";
import { rideRequests, type RideRequestInput } from "@/features/ride-requests";
import { rides } from "@/features/rides";
import { DomainError, domainCode } from "@/lib/domain-error";
import { logger } from "@/lib/observability/logger";
import {
  maxRidersFor,
  ridersToBook,
  submitRideRequest,
} from "./submit-ride-request";

jest.mock("@/features/chapters", () => {
  const getSettings = jest.fn();
  const getOperatingHours = jest.fn();
  return {
    chapters: {
      getChapter: jest.fn(),
      getSettings,
      getOperatingHours,
      getBookingPolicy: jest.fn(async () => {
        const settings = await getSettings();
        return {
          settings,
          hours: await getOperatingHours(),
          policy: {
            leadTimeHours: settings.bookingLeadTimeHours,
            horizonDays: settings.bookingHorizonDays,
            rideMinutes: settings.defaultRideMinutes,
          },
        };
      }),
    },
  };
});
jest.mock("@/features/fleet", () => ({
  fleet: { maxSeats: jest.fn(), suitableTrishawIds: jest.fn() },
}));
jest.mock("@/features/membership", () => ({
  membership: { listMembershipsOfUser: jest.fn() },
}));
jest.mock("@/features/passengers", () => ({
  ...jest.requireActual("@/features/passengers/pickup"),
  passengers: { listRidersOfAccount: jest.fn() },
}));
jest.mock("@/features/profile", () => ({
  profile: { getProfile: jest.fn().mockResolvedValue(null) },
}));
jest.mock("@/features/ride-requests", () => ({
  ...jest.requireActual("@/features/ride-requests/schemas"),
  rideRequests: {
    assertCanAsk: jest.fn(),
    submit: jest.fn(),
    announce: jest.fn(),
    requirePending: jest.fn(),
    claim: jest.fn(),
    release: jest.fn(),
    markScheduled: jest.fn(),
  },
}));
jest.mock("@/features/rides", () => ({
  ...jest.requireActual("@/features/rides/schemas"),
  rides: {
    bookedTrishawIds: jest.fn(),
    scheduleRide: jest.fn(),
    ridersBookedBetween: jest.fn(async () => false),
  },
}));
jest.mock("@/lib/observability/logger", () => ({
  logger: { error: jest.fn() },
}));

const CARER = "user-carer";
const MUNICH = "chapter-muenchen";
const NOW = new Date("2026-10-05T08:00:00Z");

const submit = rideRequests.submit as jest.Mock;
const scheduleRide = rides.scheduleRide as jest.Mock;

const settings = (overrides: object = {}) => ({
  ...DEFAULT_CHAPTER_SETTINGS,
  bookingLeadTimeHours: 48,
  bookingHorizonDays: 30,
  schedulingMethod: "scheduler",
  ...overrides,
});

const MORNINGS = {
  windows: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    weekday,
    startMinute: 600,
    endMinute: 720,
  })),
  closures: [] as string[],
};

const request = (overrides: Partial<RideRequestInput> = {}) =>
  ({
    passengerIds: ["mother"],
    model: "pleasure",
    pickup: {
      name: "Home",
      address: "Lindenweg 3",
      latitude: 48.1,
      longitude: 11.5,
    },
    window: { date: "2026-10-08", startMinute: 600, endMinute: 660 },
    ...overrides,
  }) as RideRequestInput;

const codeOf = (run: Promise<unknown>) =>
  run.then(
    () => null,
    (error) => domainCode(error),
  );

const pendingRequest = {
  id: "request-1",
  chapterId: MUNICH,
  model: "pleasure",
  roundTrip: false,
  requestedStartsAt: new Date("2026-10-08T08:00:00Z"),
  requestedEndsAt: new Date("2026-10-08T09:00:00Z"),
  pickupName: "Home",
  pickupAddress: "Lindenweg 3",
  pickupLatitude: 48.1,
  pickupLongitude: 11.5,
  destinationName: null,
  destinationAddress: null,
  destinationLatitude: null,
  destinationLongitude: null,
  passengers: [{ passenger: { id: "mother", needsWheelchairBike: false } }],
};

beforeEach(() => {
  jest.clearAllMocks();
  (passengers.listRidersOfAccount as jest.Mock).mockResolvedValue([
    { id: "mother", firstName: "Erna", lastName: "Huber", chapterId: MUNICH },
    { id: "father", firstName: "Karl", lastName: "Huber", chapterId: MUNICH },
    {
      id: "aunt",
      firstName: "Ilse",
      lastName: "Berg",
      chapterId: "chapter-hh",
    },
  ]);
  (membership.listMembershipsOfUser as jest.Mock).mockResolvedValue([
    { chapterId: MUNICH, roles: ["passenger"] },
  ]);
  (chapters.getChapter as jest.Mock).mockResolvedValue({
    id: MUNICH,
    timeZone: "Europe/Berlin",
  });
  (chapters.getSettings as jest.Mock).mockResolvedValue(settings());
  (chapters.getOperatingHours as jest.Mock).mockResolvedValue(MORNINGS);
  (fleet.maxSeats as jest.Mock).mockResolvedValue(2);
  (fleet.suitableTrishawIds as jest.Mock).mockResolvedValue(["trishaw-1"]);
  submit.mockResolvedValue({ id: "request-1", chapterId: MUNICH });
  (rideRequests.requirePending as jest.Mock).mockResolvedValue(pendingRequest);
  (rides.bookedTrishawIds as jest.Mock).mockResolvedValue(new Set());
  scheduleRide.mockResolvedValue({ id: "ride-1", returnLegId: null });
});

describe("submitRideRequest", () => {
  it("files the request in the riders' own chapter, as wall-clock instants", async () => {
    expect(await submitRideRequest(request(), CARER, NOW)).toEqual({
      id: "request-1",
      rideId: null,
    });
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        chapterId: MUNICH,
        requesterUserId: CARER,
        passengerIds: ["mother"],
        requestedStartsAt: new Date("2026-10-08T08:00:00Z"),
        requestedEndsAt: new Date("2026-10-08T09:00:00Z"),
        pickupName: "Home",
        roundTrip: false,
      }),
      { announce: true },
    );
  });

  const DOCTOR = {
    name: "Hausarzt Dr. Weber",
    address: "Marienplatz 1",
    latitude: 48.13,
    longitude: 11.57,
  };

  it("keeps a functional request's destination and round trip", async () => {
    await submitRideRequest(
      request({ model: "functional", destination: DOCTOR, roundTrip: true }),
      CARER,
      NOW,
    );
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "functional",
        destinationName: "Hausarzt Dr. Weber",
        destinationAddress: "Marienplatz 1",
        destinationLatitude: 48.13,
        destinationLongitude: 11.57,
        roundTrip: true,
      }),
      expect.anything(),
    );
  });

  it("drops a destination and round trip a client sends with a pleasure request", async () => {
    await submitRideRequest(
      request({ model: "pleasure", destination: DOCTOR, roundTrip: true }),
      CARER,
      NOW,
    );
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "pleasure",
        destinationName: null,
        destinationAddress: null,
        destinationLatitude: null,
        destinationLongitude: null,
        roundTrip: false,
      }),
      expect.anything(),
    );
  });

  it("ignores a chapter the client names and files the request in the riders' own", async () => {
    await submitRideRequest(
      { ...request(), chapterId: "chapter-hh" } as RideRequestInput,
      CARER,
      NOW,
    );
    expect(chapters.getChapter).toHaveBeenCalledWith(MUNICH);
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ chapterId: MUNICH }),
      expect.anything(),
    );
  });

  it("refuses a rider this account does not manage", async () => {
    expect(
      await codeOf(
        submitRideRequest(request({ passengerIds: ["stranger"] }), CARER, NOW),
      ),
    ).toBe("unknownPassenger");
    expect(submit).not.toHaveBeenCalled();
  });

  it("refuses riders of two chapters in one request", async () => {
    expect(
      await codeOf(
        submitRideRequest(
          request({ passengerIds: ["mother", "aunt"] }),
          CARER,
          NOW,
        ),
      ),
    ).toBe("riderNotInChapter");
  });

  it("refuses an account that is no longer a member of the riders' chapter", async () => {
    (membership.listMembershipsOfUser as jest.Mock).mockResolvedValue([]);
    expect(await codeOf(submitRideRequest(request(), CARER, NOW))).toBe(
      "notChapterMember",
    );
  });

  it("refuses more riders than the chapter's largest trishaw seats", async () => {
    (fleet.maxSeats as jest.Mock).mockResolvedValue(1);
    expect(
      await codeOf(
        submitRideRequest(
          request({ passengerIds: ["mother", "father"] }),
          CARER,
          NOW,
        ),
      ),
    ).toBe("tooManyRiders");
  });

  it("lets a rider who needs a wheelchair bike only ride alone", async () => {
    (passengers.listRidersOfAccount as jest.Mock).mockResolvedValue([
      {
        id: "mother",
        firstName: "Erna",
        lastName: "Huber",
        chapterId: MUNICH,
        needsWheelchairBike: true,
      },
      { id: "father", firstName: "Karl", lastName: "Huber", chapterId: MUNICH },
    ]);
    expect(
      await codeOf(
        submitRideRequest(
          request({ passengerIds: ["mother", "father"] }),
          CARER,
          NOW,
        ),
      ),
    ).toBe("tooManyRiders");
    await submitRideRequest(request({ passengerIds: ["mother"] }), CARER, NOW);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("caps riders at the seats of the largest trishaw and the model", () => {
    expect(maxRidersFor(1)).toBe(1);
    expect(maxRidersFor(2)).toBe(2);
    expect(maxRidersFor(4)).toBe(2);
    expect(maxRidersFor(0)).toBe(1);
  });

  it("refuses a rider already asked for in an overlapping window", async () => {
    (rideRequests.assertCanAsk as jest.Mock).mockRejectedValueOnce(
      new DomainError("alreadyRequested"),
    );
    expect(await codeOf(submitRideRequest(request(), CARER, NOW))).toBe(
      "alreadyRequested",
    );
    expect(rideRequests.assertCanAsk).toHaveBeenCalledWith(
      CARER,
      ["mother"],
      {
        startsAt: new Date("2026-10-08T08:00:00Z"),
        endsAt: new Date("2026-10-08T09:00:00Z"),
      },
      NOW,
      [],
    );
    expect(submit).not.toHaveBeenCalled();
  });

  it("refuses a rider already booked on a ride at that time", async () => {
    (rides.ridersBookedBetween as jest.Mock).mockResolvedValueOnce(true);
    expect(await codeOf(submitRideRequest(request(), CARER, NOW))).toBe(
      "riderBooked",
    );
    expect(submit).not.toHaveBeenCalled();
  });

  it("looks for a ride booked in the window for every rider asked for", async () => {
    await submitRideRequest(
      request({ passengerIds: ["mother", "father"] }),
      CARER,
      NOW,
    );
    expect(rides.ridersBookedBetween).toHaveBeenCalledWith(
      ["mother", "father"],
      {
        startsAt: new Date("2026-10-08T08:00:00Z"),
        endsAt: new Date("2026-10-08T09:00:00Z"),
      },
      [],
    );
  });

  it("passes the requester's note on with the request", async () => {
    await submitRideRequest(
      request({ note: "Please ring twice." }),
      CARER,
      NOW,
    );
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ note: "Please ring twice." }),
      expect.anything(),
    );
  });

  it("reads the booking policy of the riders' chapter as of now", async () => {
    await submitRideRequest(request(), CARER, NOW);
    expect(chapters.getBookingPolicy).toHaveBeenCalledWith(MUNICH, NOW);
  });

  it("refuses when the riders' chapter is gone", async () => {
    (chapters.getChapter as jest.Mock).mockResolvedValue(null);
    expect(await codeOf(submitRideRequest(request(), CARER, NOW))).toBe(
      "unknownChapter",
    );
    expect(submit).not.toHaveBeenCalled();
  });

  describe("lifecycle 1D", () => {
    it("refuses a window inside the lead time", async () => {
      expect(
        await codeOf(
          submitRideRequest(
            request({
              window: { date: "2026-10-06", startMinute: 600, endMinute: 660 },
            }),
            CARER,
            NOW,
          ),
        ),
      ).toBe("leadTime");
      expect(submit).not.toHaveBeenCalled();
    });

    it("refuses a window beyond the horizon", async () => {
      expect(
        await codeOf(
          submitRideRequest(
            request({
              window: { date: "2026-12-01", startMinute: 600, endMinute: 660 },
            }),
            CARER,
            NOW,
          ),
        ),
      ).toBe("beyondHorizon");
      expect(submit).not.toHaveBeenCalled();
    });

    it("refuses a window outside the riding hours", async () => {
      expect(
        await codeOf(
          submitRideRequest(
            request({
              window: { date: "2026-10-08", startMinute: 840, endMinute: 900 },
            }),
            CARER,
            NOW,
          ),
        ),
      ).toBe("outsideHours");
      expect(submit).not.toHaveBeenCalled();
    });

    it("refuses a day the chapter is closed", async () => {
      (chapters.getOperatingHours as jest.Mock).mockResolvedValue({
        ...MORNINGS,
        closures: ["2026-10-08"],
      });
      expect(await codeOf(submitRideRequest(request(), CARER, NOW))).toBe(
        "closedDate",
      );
      expect(submit).not.toHaveBeenCalled();
    });
  });

  describe("automatic scheduling", () => {
    beforeEach(() => {
      (chapters.getSettings as jest.Mock).mockResolvedValue(
        settings({ schedulingMethod: "auto" }),
      );
    });

    it("makes a ride at once when a trishaw is free, unannounced", async () => {
      expect(await submitRideRequest(request(), CARER, NOW)).toEqual({
        id: "request-1",
        rideId: "ride-1",
      });
      expect(submit).toHaveBeenCalledWith(expect.anything(), {
        announce: false,
      });
      expect(rideRequests.claim).toHaveBeenCalledWith("request-1", null);
      expect(scheduleRide).toHaveBeenCalledWith(
        expect.objectContaining({
          chapterId: MUNICH,
          passengerIds: ["mother"],
          startsAt: new Date("2026-10-08T08:00:00Z"),
        }),
        null,
        expect.objectContaining({
          requestId: "request-1",
          pickTrishaws: { candidates: ["trishaw-1"], count: 1 },
        }),
      );
      expect(rideRequests.markScheduled).toHaveBeenCalledWith(
        "request-1",
        { id: "ride-1", returnLegId: null },
        null,
      );
      expect(rideRequests.announce).not.toHaveBeenCalled();
    });

    it("books a moved ride at once, past the seat it replaces", async () => {
      expect(
        await submitRideRequest(request(), CARER, NOW, {
          replacesRideIds: ["ride-old"],
          releaseSeats: { rideId: "ride-old", passengerIds: ["mother"] },
        }),
      ).toEqual({ id: "request-1", rideId: "ride-1" });
      expect(scheduleRide).toHaveBeenCalledWith(
        expect.anything(),
        null,
        expect.objectContaining({
          replacesRideIds: ["ride-old"],
          releaseSeats: {
            rideId: "ride-old",
            passengerIds: ["mother"],
            actorUserId: CARER,
          },
        }),
      );
    });

    it("re-lists the request when every trishaw is taken", async () => {
      (rides.bookedTrishawIds as jest.Mock).mockResolvedValue(
        new Set(["trishaw-1"]),
      );
      expect(await submitRideRequest(request(), CARER, NOW)).toEqual({
        id: "request-1",
        rideId: null,
      });
      expect(rideRequests.claim).not.toHaveBeenCalled();
      expect(rideRequests.announce).toHaveBeenCalledWith("request-1");
    });

    it("hands the request back when the lock finds the trishaw gone", async () => {
      scheduleRide.mockRejectedValue(new DomainError("noTrishawFree"));
      expect(await submitRideRequest(request(), CARER, NOW)).toEqual({
        id: "request-1",
        rideId: null,
      });
      expect(rideRequests.release).toHaveBeenCalledWith("request-1");
      expect(rideRequests.markScheduled).not.toHaveBeenCalled();
      expect(rideRequests.announce).toHaveBeenCalledWith("request-1");
    });

    it("logs a failure that is not a refusal and lists the request for an admin", async () => {
      scheduleRide.mockRejectedValue(new Error("connection lost"));
      expect(await submitRideRequest(request(), CARER, NOW)).toEqual({
        id: "request-1",
        rideId: null,
      });
      expect(rideRequests.release).toHaveBeenCalledWith("request-1");
      expect(logger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          err: expect.anything(),
          request_id: "request-1",
        }),
        "automatic scheduling failed",
      );
      expect(rideRequests.announce).toHaveBeenCalledWith("request-1");
    });
  });
});

describe("ridersToBook", () => {
  it("offers a linked rider to both the carer and the rider, picked up where the rider lives", async () => {
    const linked = {
      id: "erna",
      firstName: "Erna",
      lastName: "Lund",
      chapterId: MUNICH,
      userId: "user-erna",
      managedByUserId: CARER,
      residence: null,
      address: null,
      latitude: null,
      longitude: null,
      user: {
        residence: "home",
        address: "Hauptstr. 1",
        latitude: 48.1,
        longitude: 11.5,
      },
    };
    (passengers.listRidersOfAccount as jest.Mock).mockResolvedValue([linked]);

    for (const account of [CARER, "user-erna"]) {
      expect(await ridersToBook(account)).toEqual([
        expect.objectContaining({
          id: "erna",
          bookable: true,
          home: expect.objectContaining({ address: "Hauptstr. 1" }),
        }),
      ]);
      expect(passengers.listRidersOfAccount).toHaveBeenLastCalledWith(account);
    }
  });
});
