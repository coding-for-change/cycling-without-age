"use client";

import { useEffect, useRef, useState } from "react";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { DetailSection } from "../../../_components/detail-page";
import { Segmented } from "../../../_components/segmented";

const WIDTHS = { desktop: 1120, tablet: 768, phone: 390 } as const;
type Device = keyof typeof WIDTHS;

const MAX_HEIGHT = 640;
const MIN_HEIGHT = 240;

export function EmbedPreview({
  src,
  version,
  title,
  labels,
}: {
  src: string;
  version: string;
  title: string;
  labels: Dictionary["admin"]["embeds"]["detail"]["preview"];
}) {
  const [device, setDevice] = useState<Device>("desktop");
  const [available, setAvailable] = useState<number | null>(null);
  const [content, setContent] = useState<number | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setAvailable(entry.contentRect.width),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onMessage = ({ origin, source, data }: MessageEvent) => {
      if (origin !== window.location.origin) return;
      if (!frame.current || source !== frame.current.contentWindow) return;
      if (data?.source !== "cwa-embed" || data.type !== "height") return;
      const next = Number(data.height);
      if (Number.isFinite(next)) setContent(next);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const width = WIDTHS[device];
  const scale = available ? Math.min(1, available / width) : 1;
  const height =
    content === null
      ? MAX_HEIGHT
      : Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.ceil(content * scale)));

  return (
    <DetailSection
      bordered={false}
      title={labels.title}
      description={labels.body}
      action={
        <Segmented
          value={device}
          onChange={setDevice}
          label={labels.width}
          options={[
            {
              value: "desktop",
              label: labels.desktop,
              icon: Monitor,
              iconOnly: true,
            },
            {
              value: "tablet",
              label: labels.tablet,
              icon: Tablet,
              iconOnly: true,
            },
            {
              value: "phone",
              label: labels.phone,
              icon: Smartphone,
              iconOnly: true,
            },
          ]}
        />
      }
    >
      <div
        className={cn(
          "overflow-hidden rounded-xl border border-line",
          device !== "desktop" && "bg-canvas-deep p-3",
        )}
      >
        <div
          ref={stage}
          className="overflow-hidden transition-[height] duration-200 motion-reduce:transition-none"
          style={{ height }}
        >
          {available === null ? null : (
            <div
              className={cn(
                "mx-auto overflow-hidden",
                device !== "desktop" && "rounded-lg",
              )}
              style={{ width: width * scale, height }}
            >
              <iframe
                key={version}
                ref={frame}
                src={src}
                title={title}
                className="origin-top-left border-0"
                style={{
                  width,
                  height: height / scale,
                  transform: `scale(${scale})`,
                }}
              />
            </div>
          )}
        </div>
      </div>
    </DetailSection>
  );
}
