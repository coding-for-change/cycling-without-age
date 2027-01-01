import type { RideStatusName } from "./schemas";

export const isOver = (
  ride: { status: string; endsAt: Date },
  now: Date,
): boolean => ride.status !== "cancelled" && ride.endsAt < now;

export const shownStatus = (
  ride: { status: RideStatusName; endsAt: Date },
  now: Date,
): RideStatusName =>
  ride.status === "cancelled"
    ? "cancelled"
    : isOver(ride, now)
      ? "completed"
      : "scheduled";

/**
 * Only a ride that is going ahead can be moved, staffed or booked. One whose
 * roster was closed by hand in the past stays as it was closed.
 */
export const isEditable = (ride: {
  status: string;
  completedAt: Date | null;
}): boolean => ride.status === "scheduled" && !ride.completedAt;
