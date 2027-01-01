import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { wordsLocale, type Locale as Notation } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import {
  tripDistance,
  tripText,
  type TripCopy,
  type TripLeg,
} from "@/lib/trip-distance";
import { cachedLegRoute } from "@/lib/trip-route-cached";
import { RouteSummary } from "./place";

type Props = {
  legs: TripLeg[];
  copy: TripCopy;
  language: Locale;
  notation: Notation;
  className?: string;
};

export function TripDistance(props: Props) {
  if (!props.legs.length) return null;
  return (
    <Suspense fallback={<Skeleton className="h-5 w-64 max-w-full" />}>
      <TripDistanceLine {...props} />
    </Suspense>
  );
}

async function TripDistanceLine({
  legs,
  copy,
  language,
  notation,
  className,
}: Props) {
  const trip = await tripDistance(legs, cachedLegRoute);
  if (!trip) return null;
  return (
    <RouteSummary
      text={tripText(trip, copy, {
        notation,
        words: wordsLocale(language),
        language,
      })}
      className={className}
    />
  );
}
