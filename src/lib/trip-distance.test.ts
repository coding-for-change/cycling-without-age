import en from "@/messages/app/en.json";
import {
  legsOfRides,
  thereAndBack,
  tripDistance,
  tripOf,
  tripText,
  type TripLeg,
} from "./trip-distance";

const home = { lat: 48.1, lng: 11.5 };
const doctor = { lat: 48.2, lng: 11.6 };
const cafe = { lat: 48.15, lng: 11.7 };
const there: TripLeg = { from: home, to: doctor };
const route = { distanceM: 14_000, durationSec: 3_600 };

describe("the distance of a trip", () => {
  it("is one figure for a ride that goes one way", async () => {
    const lookUp = jest.fn().mockResolvedValue(route);
    expect(await tripDistance([there], lookUp)).toEqual({
      totalM: 14_000,
      eachWayM: null,
      durationSec: 3_600,
    });
  });

  it("is twice each way when the way back mirrors the way there, looked up once", async () => {
    const lookUp = jest.fn().mockResolvedValue(route);
    expect(await tripDistance(thereAndBack(there), lookUp)).toEqual({
      totalM: 28_000,
      eachWayM: 14_000,
      durationSec: 7_200,
    });
    expect(lookUp).toHaveBeenCalledTimes(1);
  });

  it("adds both routes, without an each way, when the way back goes elsewhere", async () => {
    const lookUp = jest
      .fn()
      .mockResolvedValueOnce(route)
      .mockResolvedValueOnce({ distanceM: 9_000, durationSec: 1_800 });
    expect(
      await tripDistance([there, { from: doctor, to: cafe }], lookUp),
    ).toEqual({ totalM: 23_000, eachWayM: null, durationSec: 5_400 });
  });

  it("is unknown when there is no leg or a route is missing", async () => {
    expect(await tripDistance([], jest.fn())).toBeNull();
    expect(
      await tripDistance([there], jest.fn().mockResolvedValue(null)),
    ).toBeNull();
    expect(
      await tripDistance(
        [there, { from: doctor, to: cafe }],
        jest.fn().mockResolvedValueOnce(route).mockResolvedValueOnce(null),
      ),
    ).toBeNull();
  });
});

describe("the legs of a ride", () => {
  const places = {
    latitude: home.lat,
    longitude: home.lng,
    destinationLatitude: doctor.lat,
    destinationLongitude: doctor.lng,
  };

  it("are read from its places, skipping a leg that does not exist", () => {
    expect(legsOfRides([places, null, undefined])).toEqual([there]);
  });

  it("are none as soon as one of them has no destination", () => {
    expect(
      legsOfRides([places, { ...places, destinationLatitude: null }]),
    ).toEqual([]);
  });
});

describe("what a trip reads like", () => {
  const read = (roundTrip: boolean) =>
    tripText(tripOf(route, roundTrip), en.common.trip, {
      notation: "en-GB",
      words: "en-GB",
      language: "en",
    });

  it("names the total, each way and the riding time", () => {
    expect(read(true)).toBe(
      "28 km in total · 14 km each way · about 2 hrs riding",
    );
    expect(read(false)).toBe("14 km · about 1 hr riding");
  });
});
