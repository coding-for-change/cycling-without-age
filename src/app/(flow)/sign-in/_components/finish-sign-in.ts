import { clearOfflineCaches } from "@/lib/offline-caches";

/**
 * Enters the app after a successful sign-in with a full page load, as
 * `finishSignOut` does on the way out. A client navigation would keep the
 * router's cache, whose pages were rendered for a guest: after exploring,
 * `/onboarding` redirected to the cached guest `/passenger` and the person
 * still looked signed out.
 *
 * Never resolves, so the caller's transition stays pending and its button
 * disabled until the new page replaces this one.
 */
export async function finishSignIn(): Promise<never> {
  await clearOfflineCaches().catch(() => {});
  window.location.replace("/onboarding");
  return new Promise<never>(() => {});
}
