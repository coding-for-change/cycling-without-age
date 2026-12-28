import { passengers } from "@/features/passengers";
import { profile } from "@/features/profile";
import { rides, type BookingAnswerName } from "@/features/rides";
import { DomainError } from "@/lib/domain-error";

/**
 * A seat an admin booked, answered from the rider's side: signed in on the ride
 * page, or signed out through the link in the mail. Either way the account must
 * still speak for the rider at that moment, so a link outlives neither a rider
 * handed to someone else, nor a banned account, nor a booking an admin took back.
 */
async function bookingOf(entryId: string, userId: string, now: Date) {
  const booking = await rides.getBooking(entryId, now);
  if (!booking || booking.state === "gone") return null;
  const [rider, lockedOut] = await Promise.all([
    passengers.getPassenger(booking.passengerId),
    profile.isLockedOut(userId, now),
  ]);
  if (lockedOut || !rider || !passengers.isAccountOf(rider, userId))
    return null;
  return { booking, rider };
}

export async function bookingAnswerView(
  { entryId, userId }: { entryId: string; userId: string },
  now = new Date(),
) {
  const found = await bookingOf(entryId, userId, now);
  if (!found) return null;
  const { booking, rider } = found;
  return {
    state: booking.state,
    riderFirstName: rider.firstName,
    own: rider.userId === userId,
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    chapterName: booking.chapterName,
    timeZone: booking.timeZone,
    place: booking.place,
    bothWays: booking.bothWays,
  };
}

export type BookingAnswerView = NonNullable<
  Awaited<ReturnType<typeof bookingAnswerView>>
>;

export async function answerBooking(
  { entryId, userId }: { entryId: string; userId: string },
  answer: BookingAnswerName,
  now = new Date(),
) {
  if (!(await bookingOf(entryId, userId, now)))
    throw new DomainError("unknownPassenger");
  return rides.answerBooking(entryId, answer, userId, now);
}
