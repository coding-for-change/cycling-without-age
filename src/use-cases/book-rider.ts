import { passengers } from "@/features/passengers";
import { rides, type RideScope } from "@/features/rides";
import { DomainError } from "@/lib/domain-error";

/**
 * A rider joins a ride of their own chapter, never another chapter's. An admin
 * who books someone else's seat asks them whether they can come.
 */
export async function bookRider(
  ride: RideScope,
  passengerId: string,
  actorUserId: string,
  position?: number,
) {
  const passenger = await passengers.getPassenger(passengerId);
  if (!passenger) throw new DomainError("unknownPassenger");
  if (passenger.chapterId !== ride.chapterId)
    throw new DomainError("riderNotInChapter");
  return rides.bookRider(ride.id, passengerId, actorUserId, {
    position,
    asks: !passengers.isAccountOf(passenger, actorUserId),
  });
}
