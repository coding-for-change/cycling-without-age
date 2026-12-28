import { z } from "zod";
import { rides } from "@/features/rides";
import type { followsItsPair } from "./ride-facts";
import type { Recipient } from "./types";

export const SEAT_AUDIENCES = ["own", "caretaker"] as const;
export type SeatAudience = (typeof SEAT_AUDIENCES)[number];

export const seatAudience = { audience: z.enum(SEAT_AUDIENCES).optional() };

export const seatReaders = (
  accountUserIds: string[],
  ownSeatUserIds: (string | null)[],
): { userId: string; audience: SeatAudience }[] =>
  [...new Set(accountUserIds)].map((userId) => ({
    userId,
    audience: ownSeatUserIds.includes(userId) ? "own" : "caretaker",
  }));

export async function seatReadersOfRide(
  rideId: string,
  pair: Parameters<typeof followsItsPair>[0],
): Promise<{ userId: string; audience: SeatAudience }[]> {
  const legs = await Promise.all([
    rides.listRideParticipants(rideId),
    pair?.role === "lead"
      ? rides.listRideParticipants(pair.otherRideId).catch(() => null)
      : null,
  ]);
  return seatReaders(
    legs.flatMap((leg) => leg?.riderAccountUserIds ?? []),
    legs.flatMap((leg) => leg?.ownSeatUserIds ?? []),
  );
}

export const readersExcept = <R extends Exclude<Recipient, string>>(
  readers: R[],
  ...userIds: (string | null)[]
) => readers.filter(({ userId }) => !userIds.includes(userId));
