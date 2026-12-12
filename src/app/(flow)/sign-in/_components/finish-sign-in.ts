import { clearOfflineCaches } from "@/lib/offline-caches";

/**
 * Enters the app after a successful sign-in with a full page load, as
 * `finishSignOut` leaves it. A client navigation would keep the router's
 * cache, and every page it holds was rendered for a guest: after exploring,
 * `/onboarding` redirects to that guest `/passenger` and the person looks
 * signed out.
 */
export async function finishSignIn() {
  await clearOfflineCaches().catch(() => {});
  window.location.replace("/onboarding");
}
