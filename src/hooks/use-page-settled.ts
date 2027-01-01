import { useSyncExternalStore } from "react";

const IDLE_TIMEOUT_MS = 500;
const FALLBACK_DELAY_MS = 100;
const HYDRATION_GRACE_MS = 400;

let settled = false;
let watching = false;
const listeners = new Set<() => void>();

const settle = () => {
  settled = true;
  for (const listener of listeners) listener();
  listeners.clear();
};

const afterGrace = () => setTimeout(settle, HYDRATION_GRACE_MS);

const afterIdle = () => {
  if (typeof window.requestIdleCallback === "function")
    window.requestIdleCallback(afterGrace, { timeout: IDLE_TIMEOUT_MS });
  else setTimeout(afterGrace, FALLBACK_DELAY_MS);
};

const watch = () => {
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", afterIdle, { once: true });
  else afterIdle();
};

const subscribe = (listener: () => void) => {
  if (settled) return () => {};
  listeners.add(listener);
  if (!watching) {
    watching = true;
    watch();
  }
  return () => {
    listeners.delete(listener);
  };
};

export const usePageSettled = () =>
  useSyncExternalStore(
    subscribe,
    () => settled,
    () => false,
  );
