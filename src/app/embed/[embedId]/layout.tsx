import type { Metadata, Viewport } from "next";
import { Suspense, type ReactNode } from "react";
import { THEME_COLOR } from "@/lib/theme";
import { EmbedBridge } from "./_components/embed-bridge";

export const metadata: Metadata = {
  robots: { index: false, follow: true },
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: THEME_COLOR.light,
};

const SCROLLS_ITS_HOST = "html{overscroll-behavior:auto}";

const WITHOUT_SCRIPT =
  '@layer theme{[data-embed-skeleton]{display:none!important}div[hidden][id^="S:"]{display:block!important}}';

export default function EmbedLayout({ children }: { children: ReactNode }) {
  return (
    <div
      data-embed-root
      className="@container w-full bg-canvas text-ink"
    >
      <style>{SCROLLS_ITS_HOST}</style>
      <noscript>
        <style>{WITHOUT_SCRIPT}</style>
      </noscript>
      <Suspense fallback={null}>
        <EmbedBridge />
      </Suspense>
      {children}
    </div>
  );
}
