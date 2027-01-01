import * as Sentry from "@sentry/nextjs";
import { chapters } from "@/features/chapters";
import { fleet } from "@/features/fleet";
import { membership } from "@/features/membership";
import { passengers, pickupOf, type Pickup } from "@/features/passengers";
import { rides } from "@/features/rides";
import {
  REQUEST_LIMITS,
  rideRequestInput,
  rideRequests,
  type RideRequestData,
  type RideRequestInput,
} from "@/features/ride-requests";
import { bookingRefusal, instantOn } from "@/lib/booking-windows";
import { DomainError } from "@/lib/domain-error";
import { serializeError } from "@/lib/observability/errors";
import { logger } from "@/lib/observability/logger";
import { scheduleAutomatically } from "./schedule-from-request";

/**
 * How many riders one request may name: the seats of the chapter's largest
 * trishaw, and never more than one ride of the model takes.
 */
export const maxRidersFor = (seats: number) =>
  Math.max(1, Math.min(seats, REQUEST_LIMITS.riders));

export type BookableRider = {
  id: string;
  firstName: string;
  lastName: string;
  chapterId: string;
  bookable: boolean;
  needsWheelchairBike: boolean;
  home: Pickup | null;
};

/**
 * The riders an account books for, and whether it may still book for each:
 * only while it is a member of the rider's chapter. A carer who left the
 * chapter keeps the rider until the chapter hands them over, but cannot send
 * requests for them. A rider with an account of their own is picked up where
 * that account lives, whether they book themself or a carer books for them.
 */
export async function ridersToBook(userId: string): Promise<BookableRider[]> {
  const [riders, memberships] = await Promise.all([
    passengers.listRidersOfAccount(userId),
    membership.listMembershipsOfUser(userId),
  ]);
  const member = new Set(
    memberships
      .filter((membership) => membership.roles.length > 0)
      .map((membership) => membership.chapterId),
  );
  return riders.map((rider) => ({
    id: rider.id,
    firstName: rider.firstName,
    lastName: rider.lastName,
    chapterId: rider.chapterId,
    bookable: member.has(rider.chapterId),
    needsWheelchairBike: rider.needsWheelchairBike,
    home: pickupOf(rider),
  }));
}

const placeOf = (pickup: RideRequestData["pickup"]) => ({
  pickupName: pickup?.name ?? null,
  pickupAddress: pickup?.address ?? null,
  pickupLatitude: pickup?.latitude ?? null,
  pickupLongitude: pickup?.longitude ?? null,
});

/**
 * Lifecycle 1B–1D. The chapter is the riders' own, read from the riders this
 * account manages — never one the client names — and the window must pass the
 * chapter's booking policy on its own wall clock. A chapter that schedules
 * automatically gets a ride straight away when a trishaw is free; otherwise,
 * or when none is, the request waits on the Ride Request List.
 */
export async function submitRideRequest(
  input: RideRequestInput,
  userId: string,
  now = new Date(),
  {
    replacesRideIds = [],
    replacesRequestIds = [],
    releaseSeats = null,
  }: {
    replacesRideIds?: string[];
    replacesRequestIds?: string[];
    releaseSeats?: { rideId: string; passengerIds: string[] } | null;
  } = {},
) {
  const data = rideRequestInput.parse(input);
  const riders = await ridersToBook(userId);
  const chosen = data.passengerIds.map((id) =>
    riders.find((rider) => rider.id === id),
  );
  if (chosen.some((rider) => !rider)) throw new DomainError("unknownPassenger");
  const picked = chosen as BookableRider[];
  const chapterId = picked[0].chapterId;
  if (picked.some((rider) => rider.chapterId !== chapterId))
    throw new DomainError("riderNotInChapter");
  if (picked.some((rider) => !rider.bookable))
    throw new DomainError("notChapterMember");

  const [chapter, { settings, hours, policy }, seats] = await Promise.all([
    chapters.getChapter(chapterId),
    chapters.getBookingPolicy(chapterId, now),
    fleet.maxSeats(chapterId),
  ]);
  if (!chapter) throw new DomainError("unknownChapter");
  if (
    picked.length > maxRidersFor(seats) ||
    (picked.length > 1 && picked.some((rider) => rider.needsWheelchairBike))
  )
    throw new DomainError("tooManyRiders");

  const { date, startMinute, endMinute } = data.window;
  const requestedStartsAt = instantOn(date, startMinute, chapter.timeZone);
  const requestedEndsAt = instantOn(date, endMinute, chapter.timeZone);
  const refusal = bookingRefusal(
    { startsAt: requestedStartsAt, endsAt: requestedEndsAt },
    hours,
    policy,
    chapter.timeZone,
    now,
  );
  if (refusal) throw new DomainError(refusal);

  const window = { startsAt: requestedStartsAt, endsAt: requestedEndsAt };
  const riderIds = picked.map((rider) => rider.id);
  await rideRequests.assertCanAsk(
    userId,
    riderIds,
    window,
    now,
    replacesRequestIds,
  );
  if (await rides.ridersBookedBetween(riderIds, window, replacesRideIds))
    throw new DomainError("riderBooked");

  const functional = data.model === "functional";
  const automatic = settings.schedulingMethod === "auto";
  const request = await rideRequests.submit(
    {
      chapterId,
      requesterUserId: userId,
      model: data.model,
      passengerIds: riderIds,
      ...placeOf(data.pickup),
      destinationName: functional ? (data.destination?.name ?? null) : null,
      destinationAddress: functional
        ? (data.destination?.address ?? null)
        : null,
      destinationLatitude: functional
        ? (data.destination?.latitude ?? null)
        : null,
      destinationLongitude: functional
        ? (data.destination?.longitude ?? null)
        : null,
      roundTrip: functional && data.roundTrip,
      requestedStartsAt,
      requestedEndsAt,
      note: data.note,
    },
    { announce: !automatic },
  );
  if (!automatic) return { id: request.id, rideId: null };

  const ride = await scheduleAutomatically(request.id, {
    replacesRideIds,
    releaseSeats: releaseSeats && { ...releaseSeats, actorUserId: userId },
  }).catch((error) => {
    Sentry.captureException(error);
    logger.error(
      { err: serializeError(error), request_id: request.id },
      "automatic scheduling failed",
    );
    return null;
  });
  if (!ride) await rideRequests.announce(request.id);
  return { id: request.id, rideId: ride?.id ?? null };
}
