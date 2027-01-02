import {
  OpenInMapsSheet,
  type MapPlace,
  type OpenInMapsStrings,
} from "@/features/rides/components/open-in-maps-sheet";
import { StaticMap } from "@/features/rides/components/static-map";
import { hasStaticMap } from "@/features/rides/components/static-map-url";
import type { Locale } from "@/lib/format";
import { formatMessage } from "@/lib/i18n/format";

const placeName = (place: MapPlace) =>
  place.name?.trim() || place.address?.trim() || null;

export const hasDetailMap = (place: MapPlace) =>
  placeName(place) !== null && hasStaticMap(place.latitude, place.longitude);

export function DetailMap({
  place,
  mapOf,
  strings,
  words,
}: {
  place: MapPlace;
  mapOf: string;
  strings: OpenInMapsStrings;
  words: Locale;
}) {
  const name = placeName(place);
  if (!name || !hasDetailMap(place)) return null;

  return (
    <OpenInMapsSheet
      place={place}
      strings={strings}
      words={words}
      className="desktop:h-full"
    >
      <StaticMap
        lat={place.latitude}
        lng={place.longitude}
        label={formatMessage(mapOf, { place: name }, words)}
        className="desktop:aspect-auto desktop:h-full"
      />
    </OpenInMapsSheet>
  );
}
