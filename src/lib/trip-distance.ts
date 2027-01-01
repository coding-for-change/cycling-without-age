import {
  formatDistance,
  formatDuration,
  type Locale as Notation,
} from "@/lib/format";
import { distanceMeters, type Coords } from "@/lib/geo";
import { formatMessage } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locales";

export type TripLeg = { from: Coords; to: Coords };
export type LegRoute = { distanceM: number; durationSec: number };
export type Trip = {
  totalM: number;
  eachWayM: number | null;
  durationSec: number;
};

const SAME_PLACE_M = 50;
const ROUND_TO_SEC = 5 * 60;

type RidePlaces = {
  latitude: number | null;
  longitude: number | null;
  destinationLatitude: number | null;
  destinationLongitude: number | null;
};

export const legOfRide = (ride: RidePlaces): TripLeg | null =>
  ride.latitude === null ||
  ride.longitude === null ||
  ride.destinationLatitude === null ||
  ride.destinationLongitude === null
    ? null
    : {
        from: { lat: ride.latitude, lng: ride.longitude },
        to: { lat: ride.destinationLatitude, lng: ride.destinationLongitude },
      };

export function legsOfRides(rides: (RidePlaces | null | undefined)[]) {
  const legs: TripLeg[] = [];
  for (const ride of rides) {
    if (!ride) continue;
    const leg = legOfRide(ride);
    if (!leg) return [];
    legs.push(leg);
  }
  return legs;
}

export const thereAndBack = ({ from, to }: TripLeg): TripLeg[] => [
  { from, to },
  { from: to, to: from },
];

const mirrored = (a: TripLeg, b: TripLeg) =>
  distanceMeters(a.from, b.to) < SAME_PLACE_M &&
  distanceMeters(a.to, b.from) < SAME_PLACE_M;

export const tripOf = (route: LegRoute, roundTrip: boolean): Trip =>
  roundTrip
    ? {
        totalM: route.distanceM * 2,
        eachWayM: route.distanceM,
        durationSec: route.durationSec * 2,
      }
    : {
        totalM: route.distanceM,
        eachWayM: null,
        durationSec: route.durationSec,
      };

export async function tripDistance(
  legs: TripLeg[],
  routeOf: (leg: TripLeg) => Promise<LegRoute | null>,
): Promise<Trip | null> {
  const [first, second] = legs;
  if (!first) return null;
  if (!second || mirrored(first, second)) {
    const route = await routeOf(first);
    return route && tripOf(route, Boolean(second));
  }
  const [there, back] = await Promise.all([routeOf(first), routeOf(second)]);
  return there && back
    ? {
        totalM: there.distanceM + back.distanceM,
        eachWayM: null,
        durationSec: there.durationSec + back.durationSec,
      }
    : null;
}

export type TripCopy = { total: string; eachWay: string };

export function tripText(
  trip: Trip,
  copy: TripCopy,
  locales: { notation: Notation; words: Notation; language: Locale },
) {
  const seconds =
    trip.durationSec > 2 * ROUND_TO_SEC
      ? Math.round(trip.durationSec / ROUND_TO_SEC) * ROUND_TO_SEC
      : Math.max(60, trip.durationSec);
  return formatMessage(
    trip.eachWayM === null ? copy.total : copy.eachWay,
    {
      total: formatDistance(trip.totalM, locales.notation),
      each: formatDistance(trip.eachWayM ?? trip.totalM, locales.notation),
      duration: formatDuration(seconds, locales.words),
    },
    locales.language,
  );
}
