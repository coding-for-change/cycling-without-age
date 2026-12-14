import { Capacitor, registerPlugin } from "@capacitor/core";
import type { GoogleClientIds } from "@/lib/google";
import { nativePlatform } from "./platform";

export type GoogleAuthorization = { idToken: string };

type GoogleSignInPlugin = {
  authorize(options: {
    clientId: string;
    nonce: string;
  }): Promise<GoogleAuthorization>;
};

const PLUGIN = "GoogleSignIn";

const GoogleSignIn = registerPlugin<GoogleSignInPlugin>(PLUGIN);

/**
 * Android's Credential Manager asks for the website's client ID and issues
 * the token to it; the iOS app signs in as its own Google client.
 */
const clientIdForThisApp = ({ web, ios }: GoogleClientIds) => {
  switch (nativePlatform()) {
    case "android":
      return web;
    case "ios":
      return ios;
    default:
      return null;
  }
};

/**
 * Google refuses sign-ins inside the app's WebView, so the apps offer Google
 * only in a build that has the native sign-in.
 */
export const isGoogleSignInAvailable = (clientIds: GoogleClientIds) =>
  Capacitor.isPluginAvailable(PLUGIN) && clientIdForThisApp(clientIds) !== null;

/**
 * Opens Google's sign-in: Credential Manager on Android
 * (`GoogleSignInPlugin.java`), Apple's login browser on iOS
 * (`GoogleSignInPlugin.swift`). `hashedNonce` ends up in the ID token; a
 * dismissed sign-in rejects with the code `CANCELED`.
 */
export async function authorizeWithGoogle(
  clientIds: GoogleClientIds,
  hashedNonce: string,
): Promise<GoogleAuthorization> {
  const clientId = clientIdForThisApp(clientIds);
  if (!clientId) throw new Error("Google sign-in is not available here");
  return GoogleSignIn.authorize({ clientId, nonce: hashedNonce });
}
