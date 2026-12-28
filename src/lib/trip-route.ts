import { cyclingRoute } from "@/lib/mapbox";
import { trishawRoute } from "@/lib/trishaw-pace";
import type { TripLeg } from "@/lib/trip-distance";

export const legRoute = async ({ from, to }: TripLeg) =>
  trishawRoute(await cyclingRoute(from, to));
