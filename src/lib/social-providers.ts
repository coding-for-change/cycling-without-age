import { verifyProviderIdToken } from "better-auth/oauth2";
import { apple, google } from "better-auth/social-providers";
import { appleProviderOptions, type AppleCredentials } from "@/lib/apple";
import { googleProviderOptions, type GoogleCredentials } from "@/lib/google";

type EndpointContext = Parameters<typeof verifyProviderIdToken>[3];

/**
 * The provider options `auth.ts` hands to better-auth. An ID token from the
 * apps passes `requireRawNonce` first, then better-auth's own signature,
 * issuer, audience and age check.
 */
export const appleWithRawNonce = (credentials: AppleCredentials) => {
  const betterAuthApple = apple(appleProviderOptions(credentials));
  return appleProviderOptions(
    credentials,
    (token, nonce, context?: EndpointContext) =>
      verifyProviderIdToken(betterAuthApple, token, nonce, context),
  );
};

export const googleWithRawNonce = (credentials: GoogleCredentials) => {
  const betterAuthGoogle = google(googleProviderOptions(credentials));
  return googleProviderOptions(
    credentials,
    (token, nonce, context?: EndpointContext) =>
      verifyProviderIdToken(betterAuthGoogle, token, nonce, context),
  );
};
