import { useSyncExternalStore } from "react";

const IDLE_TIMEOUT_MS = 500;
const FALLBACK_DELAY_MS = 100;
// Suspense boundaries further down can still be hydrating at the first idle
// moment, so the page waits a beat longer before calling itself settled.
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
  if (document.readyState === "complete") afterIdle();
  else window.addEventListener("load", afterIdle, { once: true });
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

/**
 * False until the first page load has streamed in and React has had an idle
 * moment to hydrate it; true from then on, also after client navigation. A
 * modal opened before that hides half-hydrated markup from screen readers,
 * which React then reports as a hydration mismatch.
 */
export const usePageSettled = () =>
  useSyncExternalStore(
    subscribe,
    () => settled,
    () => false,
  );
