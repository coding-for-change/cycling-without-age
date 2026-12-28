import type { GoogleClientIds } from "@/lib/google";
import { authClient } from "@/lib/auth-client";
import {
  authorizeWithGoogle,
  type GoogleAuthorization,
} from "@/lib/native/google-sign-in";
import {
  createNonce,
  failedOrCanceled,
  failedOrSuspended,
  type SignInOutcome,
} from "./provider-sign-in";

export type GoogleSignInMode = "redirect" | "native" | "hidden";

/**
 * The website signs in with Google's redirect. The apps can't, because Google
 * refuses sign-ins inside a WebView: they sign in natively, and an app build
 * without the native sign-in shows no Google button at all.
 */
export function googleSignInMode({
  inApp,
  nativeAvailable,
}: {
  inApp: boolean;
  nativeAvailable: boolean;
}): GoogleSignInMode {
  if (!inApp) return "redirect";
  return nativeAvailable ? "native" : "hidden";
}

export async function redirectToGoogle(): Promise<SignInOutcome> {
  const { error } = await authClient.signIn.social({
    provider: "google",
    callbackURL: "/onboarding",
    errorCallbackURL: "/sign-in",
  });
  return error ? "failed" : "redirecting";
}

/**
 * Google's native sign-in signs the SHA-256 of the nonce, better-auth gets the
 * raw one together with the ID token.
 */
export async function signInWithGoogleInApp(
  clientIds: GoogleClientIds,
): Promise<SignInOutcome> {
  const nonce = await createNonce();
  let authorization: GoogleAuthorization;
  try {
    authorization = await authorizeWithGoogle(clientIds, nonce.hashed);
  } catch (error) {
    return failedOrCanceled(error);
  }

  const { error } = await authClient.signIn.social({
    provider: "google",
    idToken: { token: authorization.idToken, nonce: nonce.raw },
  });
  return error ? failedOrSuspended(error) : "signedIn";
}
