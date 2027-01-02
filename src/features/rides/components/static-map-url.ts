const MIN_WIDTH = 640;
const MAX_SIDE = 1280;
const STYLE = { light: "light-v11", dark: "dark-v11" } as const;

export type StaticMapSize = { width: number; height: number };

export function staticMapSize(width: number, height: number): StaticMapSize {
  const scale = Math.min(
    MAX_SIDE / Math.max(width, height),
    Math.max(1, MIN_WIDTH / width),
  );
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function staticMapUrl({
  lat,
  lng,
  zoom,
  theme,
  token,
  size,
}: {
  lat: number;
  lng: number;
  zoom: number;
  theme: keyof typeof STYLE;
  token: string;
  size: StaticMapSize;
}) {
  const center = `${lng.toFixed(5)},${lat.toFixed(5)},${zoom},0`;
  return `https://api.mapbox.com/styles/v1/mapbox/${STYLE[theme]}/static/${center}/${size.width}x${size.height}@2x?access_token=${encodeURIComponent(token)}`;
}

export const hasStaticMap = (
  lat: number | null | undefined,
  lng: number | null | undefined,
) =>
  Boolean(process.env.NEXT_PUBLIC_MAPBOX_TOKEN) && lat != null && lng != null;
