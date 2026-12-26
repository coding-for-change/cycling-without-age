"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const RIDE = /^\/embed\/[^/]+\/rides\/([^/]+)/;
const EMBED = /^\/embed\/([a-z0-9]{8,64})(?:\/|$)/i;
const ROOT = "[data-embed-root]";

const counted = new Set<string>();

const framed = () => window.parent !== window;

const tellHost = (message: Record<string, unknown>) => {
  if (framed())
    window.parent.postMessage({ source: "cwa-embed", ...message }, "*");
};

function hostName() {
  const origin = window.location.ancestorOrigins?.[0] || document.referrer;
  try {
    return new URL(origin).hostname;
  } catch {
    return "";
  }
}

function countView() {
  const id = EMBED.exec(window.location.pathname)?.[1];
  const preview =
    new URLSearchParams(window.location.search).get("preview") === "1";
  if (!id || preview || !framed() || counted.has(id)) return;
  counted.add(id);
  const url = `/api/embed/${id}/view`;
  const host = hostName();
  if (!navigator.sendBeacon?.(url, host))
    fetch(url, { method: "POST", body: host, keepalive: true }).catch(() => {});
}

export function EmbedBridge() {
  const pathname = usePathname();
  const previous = useRef<string | null>(null);

  useEffect(() => {
    countView();
    const root = document.querySelector(ROOT);
    if (!root || !framed()) return;

    const sendHeight = () =>
      tellHost({
        type: "height",
        height: Math.ceil(root.getBoundingClientRect().height),
      });
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return;
      if (event.data?.source !== "cwa-embed-host") return;
      if (event.data.type !== "hello") return;
      document.documentElement.style.overflow = "hidden";
      sendHeight();
    };

    const observer = new ResizeObserver(sendHeight);
    observer.observe(root);
    window.addEventListener("message", onMessage);
    tellHost({ type: "ready" });
    return () => {
      observer.disconnect();
      window.removeEventListener("message", onMessage);
    };
  }, []);

  useEffect(() => {
    tellHost({
      type: "ride",
      ride: RIDE.exec(pathname)?.[1] ?? null,
      moved: previous.current !== null && previous.current !== pathname,
    });
    previous.current = pathname;
  }, [pathname]);

  return null;
}

export function EmbedLanguage({ language }: { language: string }) {
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return null;
}
