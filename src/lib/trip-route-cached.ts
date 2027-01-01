import { cacheLife } from "next/cache";
import type { TripLeg } from "@/lib/trip-distance";
import { legRoute } from "@/lib/trip-route";

async function cachedRoute(leg: TripLeg) {
  "use cache";
  cacheLife("days");
  const route = await legRoute(leg);
  if (!route) throw new Error("route unavailable");
  return route;
}

export const cachedLegRoute = (leg: TripLeg) =>
  cachedRoute(leg).catch(() => null);
