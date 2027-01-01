"use client";

import { useEffect, useState } from "react";
import { useResolvedTheme } from "@/lib/theme/client";
import { START_MARKER } from "@/lib/map-markers";
import { cn } from "@/lib/utils";
import {
  staticMapSize,
  staticMapUrl,
  type StaticMapSize,
} from "./static-map-url";

const SETTLE_MS = 250;

function useStaticMapSize(element: HTMLElement | null) {
  const [size, setSize] = useState<StaticMapSize | null>(null);

  useEffect(() => {
    if (!element) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let measured = false;

    const measure = () => {
      const { offsetWidth, offsetHeight } = element;
      if (!offsetWidth || !offsetHeight) return;
      measured = true;
      const next = staticMapSize(offsetWidth, offsetHeight);
      setSize((current) =>
        current?.width === next.width && current.height === next.height
          ? current
          : next,
      );
    };

    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      if (measured) timer = setTimeout(measure, SETTLE_MS);
      else measure();
    });
    observer.observe(element);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [element]);

  return size;
}

export function StaticMap({
  lat,
  lng,
  label,
  zoom = 14.5,
  className,
}: {
  lat: number | null | undefined;
  lng: number | null | undefined;
  label: string;
  zoom?: number;
  className?: string;
}) {
  const theme = useResolvedTheme();
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const size = useStaticMapSize(element);
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  if (!token || lat == null || lng == null) return null;

  return (
    <div
      ref={setElement}
      className={cn(
        "relative aspect-2/1 w-full overflow-hidden rounded-(--r-cover) bg-canvas-deep",
        className,
      )}
    >
      {size ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={staticMapUrl({ lat, lng, zoom, theme, token, size })}
          alt={label}
          width={size.width}
          height={size.height}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full object-cover motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300"
        />
      ) : null}
      <span
        aria-hidden
        className={cn(
          START_MARKER,
          "pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
        )}
      />
    </div>
  );
}
