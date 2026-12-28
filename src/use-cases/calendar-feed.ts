import {
  getEmailStrings,
  resolveEmailLocale,
  type EmailStrings,
} from "@/emails/strings";
import { calendarFeeds } from "@/features/calendar-feeds";
import { membership } from "@/features/membership";
import { passengers } from "@/features/passengers";
import { rides } from "@/features/rides";
import { APP_URL } from "@/lib/app-url";
import { renderIcs, rideUid, type IcsEvent } from "@/lib/ics";
import { serializeError } from "@/lib/observability/errors";
import { logger } from "@/lib/observability/logger";
import { formatMessage } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locales";

type FeedStrings = EmailStrings["calendarFeed"];

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A client drops whatever a feed stops listing, so the window reaches back far
 * enough that last month's rides stay on the wall, and forward past anything a
 * chapter plans today.
 */
const PAST_DAYS = 90;
const FUTURE_DAYS = 400;
const REFRESH_MINUTES = 60;

const PROD_ID = "-//Coding for Change//CWA GO//EN";

const place = (name: string | null, address: string | null) =>
  [name, address].filter(Boolean).join(", ") || null;

/**
 * `/pilot`'s own rule: a ride is a pilot's to read only while they hold the
 * pilot role in its chapter. A demoted or departed pilot keeps their
 * `RideAssignment` rows, so this — not the assignment — decides.
 */
async function audienceOf(userId: string): Promise<rides.FeedAudience> {
  const [memberships, managed, own] = await Promise.all([
    membership.listMembershipsOfUser(userId),
    passengers.listPassengersManagedBy(userId),
    passengers.getOwnPassenger(userId),
  ]);
  const riders = own ? [...managed, own] : managed;
  return {
    pilotChapterIds: memberships
      .filter(({ roles }) => roles.includes("pilot"))
      .map(({ chapterId }) => chapterId),
    passengerIds: [...new Set(riders.map(({ id }) => id))],
  };
}

/**
 * An announced event shows its meeting point, which every rider of the chapter
 * can already see. Any other ride may start at a rider's front door, and
 * nothing on the ride says so, so those show the chapter's own place instead.
 */
function locationOf({
  model,
  announced,
  locationName,
  locationAddress,
  chapter,
}: rides.RideFeedRow) {
  const meetingPoint =
    model === "event" && announced
      ? place(locationName, locationAddress)
      : null;
  return (
    meetingPoint ?? place(chapter.careHomeName, chapter.address) ?? chapter.name
  );
}

function toEvent(
  ride: rides.RideFeedRow,
  strings: FeedStrings,
  pilotChapterIds: string[],
  locale: Locale,
): IcsEvent {
  const piloting =
    ride.assignments.length > 0 && pilotChapterIds.includes(ride.chapterId);
  const url = `${APP_URL}/${piloting ? "pilot" : "passenger"}/rides/${ride.id}`;
  const cancelled = ride.status === "cancelled";

  return {
    uid: rideUid(ride.id),
    start: ride.startsAt,
    end: ride.endsAt,
    stamp: ride.updatedAt,
    summary: cancelled
      ? formatMessage(strings.cancelled, { title: strings.title }, locale)
      : strings.title,
    location: locationOf(ride),
    description: formatMessage(strings.details, { url }, locale),
    url,
    status: cancelled ? "CANCELLED" : "CONFIRMED",
  };
}

/**
 * The whole feed for one address, or `null` when the address opens nothing —
 * unknown, reset, turned off, or its owner banned. The caller cannot tell
 * those apart, and neither can whoever is holding the link.
 */
export async function renderCalendarFeed(
  token: string,
  now = new Date(),
): Promise<string | null> {
  const feed = await calendarFeeds.openFeed(token, now);
  if (!feed) return null;

  const audience = await audienceOf(feed.userId);
  const [list] = await Promise.all([
    rides.listRidesForCalendarFeed(
      feed.userId,
      audience,
      new Date(now.getTime() - PAST_DAYS * DAY_MS),
      new Date(now.getTime() + FUTURE_DAYS * DAY_MS),
      now,
    ),
    calendarFeeds
      .recordFetch(feed.id, now)
      .catch((error) =>
        logger.warn(
          { err: serializeError(error), feed_id: feed.id },
          "calendar feed fetch not recorded",
        ),
      ),
  ]);

  const locale = resolveEmailLocale(feed.locale);
  const strings = getEmailStrings(locale).calendarFeed;

  return renderIcs({
    prodId: PROD_ID,
    name: strings.name,
    description: strings.description,
    refreshMinutes: REFRESH_MINUTES,
    events: list.map((ride) =>
      toEvent(ride, strings, audience.pilotChapterIds, locale),
    ),
  });
}
