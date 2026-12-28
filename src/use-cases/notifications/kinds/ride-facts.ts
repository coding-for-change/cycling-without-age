import { z } from "zod";
import type { EmailStrings } from "@/emails/strings";
import { RIDE_MODELS, rides } from "@/features/rides";
import { calendarDate } from "@/lib/calendar";
import type { DomainEvent } from "@/lib/events/catalog";
import {
  FALLBACK_LOCALE,
  formatLongDateWithWeekday,
  formatTimeRange,
  wordsLocale,
} from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { serializeError } from "@/lib/observability/errors";
import { logger } from "@/lib/observability/logger";
import { legsOfRides, tripDistance, tripText } from "@/lib/trip-distance";
import { legRoute } from "@/lib/trip-route";
import { chapterAdminIds, excluding } from "./lookups";

/**
 * What every ride message says about the ride: its name, when and where. The
 * instants travel as ISO strings with the chapter's zone, because the message
 * is written later, once per recipient, in their language — and the time must
 * read as the chapter's wall clock wherever the reader is.
 */
export const rideFacts = {
  rideTitle: z.string().nullable(),
  model: z.enum(RIDE_MODELS).nullable(),
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  timeZone: z.string().nullable(),
  place: z.string().nullable(),
  destination: z.string().nullable(),
  chapterName: z.string().nullable(),
  bothWays: z.boolean(),
};

export type RideFacts = {
  [K in keyof typeof rideFacts]: z.infer<(typeof rideFacts)[K]>;
};

type Pair = Extract<DomainEvent, { type: "ride.cancelled" }>["pair"];

export const followsItsPair = (pair: Pair) => pair?.role === "follow";

export async function factsOfRide(
  rideId: string,
  pair: Pair = null,
): Promise<RideFacts> {
  const ride = await rides.getRideFacts(rideId);
  return {
    rideTitle: ride?.title ?? null,
    model: ride?.model ?? null,
    startsAt: ride?.startsAt.toISOString() ?? null,
    endsAt: ride?.endsAt.toISOString() ?? null,
    timeZone: ride?.chapter.timeZone ?? null,
    place: ride?.locationName ?? null,
    destination: ride?.destinationName ?? null,
    chapterName: ride?.chapter.name ?? null,
    bothWays: pair?.role === "lead",
  };
}

/**
 * A ride can be gone by the time the worker gets to its event — deleted
 * straight after it was cancelled, say. Nobody is told about a ride that no
 * longer exists.
 */
export const rideStillExists = async (rideId: string) =>
  (await rides.getRideFacts(rideId)) !== null;

/**
 * A ride already over is history: an admin filling in who rode last Monday
 * tells nobody they are "piloting on Monday".
 */
export const rideNotOver = async (rideId: string, now = new Date()) => {
  const ride = await rides.getRideFacts(rideId);
  return ride !== null && ride.endsAt > now;
};

export const tripFacts = {
  tripTotalM: z.string().regex(/^\d+$/).nullable().optional(),
  tripEachWayM: z.string().regex(/^\d+$/).nullable().optional(),
  tripSeconds: z.string().regex(/^\d+$/).nullable().optional(),
};

type TripFacts = {
  [K in keyof typeof tripFacts]?: z.infer<(typeof tripFacts)[K]>;
};

const digits = (value: number) => String(Math.round(value));

/**
 * How far the pilot would ride, looked up once per event. A ride without two
 * places, or a lookup that fails, leaves the message without a distance.
 */
export async function tripOfRide(
  rideId: string,
  pair: Pair,
): Promise<TripFacts> {
  if (followsItsPair(pair)) return {};
  try {
    const ride = await rides.getRideFacts(rideId);
    if (ride?.model !== "functional") return {};
    const trip = await tripDistance(
      legsOfRides([
        ride,
        pair?.role === "lead" ? (ride.returnLeg ?? ride.returnLegOf) : null,
      ]),
      legRoute,
    );
    return trip
      ? {
          tripTotalM: digits(trip.totalM),
          tripEachWayM: trip.eachWayM === null ? null : digits(trip.eachWayM),
          tripSeconds: digits(trip.durationSec),
        }
      : {};
  } catch (error) {
    logger.warn(
      { err: serializeError(error), ride_id: rideId },
      "ride distance unavailable",
    );
    return {};
  }
}

export const withTrip = (
  body: string,
  facts: TripFacts,
  strings: EmailStrings,
  locale: Locale,
) =>
  facts.tripTotalM && facts.tripSeconds
    ? `${body} ${tripText(
        {
          totalM: Number(facts.tripTotalM),
          eachWayM: facts.tripEachWayM ? Number(facts.tripEachWayM) : null,
          durationSec: Number(facts.tripSeconds),
        },
        strings.rideCommon.trip,
        {
          notation: notationOf(locale),
          words: wordsLocale(locale),
          language: locale,
        },
      )}`
    : body;

// A message has no browser to ask, and bare "en" would pick US notation —
// 2:00 PM for a ride in Munich. English mail uses the European fallback.
const notationOf = (locale: Locale) =>
  locale === "en" ? FALLBACK_LOCALE : wordsLocale(locale);

export function rideWords(
  facts: RideFacts,
  strings: EmailStrings,
  locale: Locale,
) {
  const copy = strings.rideCommon;
  const notation = notationOf(locale);
  const known = facts.startsAt && facts.endsAt && facts.timeZone;
  return {
    ride:
      facts.rideTitle ?? (facts.model ? copy.models[facts.model] : copy.aRide),
    date: known
      ? formatLongDateWithWeekday(
          calendarDate(new Date(facts.startsAt!), facts.timeZone!),
          notation,
        )
      : copy.soon,
    time: known
      ? formatTimeRange(
          facts.startsAt!,
          facts.endsAt!,
          notation,
          facts.timeZone!,
        )
      : copy.timeToFollow,
    place: facts.place ?? facts.chapterName ?? copy.meetingPoint,
    destination: facts.destination ?? copy.theDestination,
    chapter: facts.chapterName ?? copy.theChapter,
  };
}

/**
 * Its pilots, the accounts behind its riders and, when asked, its admins. A
 * message that speaks for both legs reaches everyone on either.
 */
export async function rideAudience(
  rideId: string,
  pair: Pair,
  { admins, actorUserId }: { admins: boolean; actorUserId: string | null },
) {
  // The way back's people are a bonus on the way there's message: if looking
  // them up fails, the way there's people are still told, rather than nobody.
  const [ride, back] = await Promise.all([
    rides.listRideParticipants(rideId),
    pair?.role === "lead"
      ? rides.listRideParticipants(pair.otherRideId).catch(() => null)
      : null,
  ]);
  const legs = [ride, back];
  if (!ride) return [];
  const chapterAdmins = admins ? await chapterAdminIds(ride.chapterId) : [];
  return excluding(
    [
      ...new Set([
        ...legs.flatMap((leg) =>
          leg ? [...leg.pilotUserIds, ...leg.riderAccountUserIds] : [],
        ),
        ...chapterAdmins,
      ]),
    ],
    actorUserId,
  );
}
