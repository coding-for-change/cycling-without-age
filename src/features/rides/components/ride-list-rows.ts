import "server-only";
import { avatarSeed, avatarSvg } from "@/lib/avatar";
import type { RideCalendarRow } from "../facade";
import { shownStatus } from "../ride-status";
import { ridePilots, rideTrishaws } from "./ride-presentation";

export type ListRide = {
  id: string;
  startsAt: Date;
  endsAt: Date;
  model: RideCalendarRow["model"];
  status: RideCalendarRow["status"];
  title: string | null;
  locationName: string | null;
  destinationName: string | null;
  riders: number;
  capacity: number | null;
  requiredPilots: number;
  pilots: { id: string; name: string; avatar: string }[];
  trishaws: string[];
  grounded: boolean;
};

export type ListRidePage = {
  past: ListRide[];
  rides: ListRide[];
  nextCursor: string | null;
};

export function toListRide(ride: RideCalendarRow, now: Date): ListRide {
  const status = shownStatus(ride, now);
  return {
    id: ride.id,
    startsAt: ride.startsAt,
    endsAt: ride.endsAt,
    model: ride.model,
    status,
    title: ride.title,
    locationName: ride.locationName,
    destinationName: ride.destinationName,
    riders: ride._count.roster,
    capacity: ride.capacity,
    requiredPilots: ride.requiredPilots,
    pilots: ridePilots(ride).map(({ user }) => ({
      id: user.id,
      name: user.name,
      avatar: avatarSvg(avatarSeed(user.email)),
    })),
    trishaws: rideTrishaws(ride).map((trishaw) => trishaw.name),
    grounded:
      status === "scheduled" &&
      rideTrishaws(ride).some((trishaw) => trishaw.status !== "active"),
  };
}

export const toListPage = (
  page: {
    past: RideCalendarRow[];
    rides: RideCalendarRow[];
    nextCursor: string | null;
  },
  now = new Date(),
): ListRidePage => ({
  past: page.past.map((ride) => toListRide(ride, now)),
  rides: page.rides.map((ride) => toListRide(ride, now)),
  nextCursor: page.nextCursor,
});
