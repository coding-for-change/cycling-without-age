import { keepNativeAppleRefreshTokenAction } from "@/features/accounts/actions";
import { authClient } from "@/lib/auth-client";
import {
  authorizeWithApple,
  type AppleAuthorization,
} from "@/lib/native/apple-sign-in";
import {
  createNonce,
  failedOrCanceled,
  failedOrSuspended,
  type SignInOutcome,
} from "./provider-sign-in";

/**
 * The iOS system sheet signs in and better-auth checks its identity token.
 * Apple signs the SHA-256 of the nonce, better-auth gets the raw one.
 */
export async function signInWithApple(): Promise<SignInOutcome> {
  const nonce = await createNonce();
  let authorization: AppleAuthorization;
  try {
    authorization = await authorizeWithApple(nonce.hashed);
  } catch (error) {
    return failedOrCanceled(error);
  }

  // Apple shares the name only the first time someone signs in to the app.
  const { givenName, familyName } = authorization;
  const { error } = await authClient.signIn.social({
    provider: "apple",
    idToken: {
      token: authorization.identityToken,
      nonce: nonce.raw,
      ...(givenName || familyName
        ? { user: { name: { firstName: givenName, lastName: familyName } } }
        : {}),
    },
  });
  if (error) return failedOrSuspended(error);

  // Already signed in: without the refresh token only the revoke at account deletion is missing.
  await keepNativeAppleRefreshTokenAction(
    authorization.authorizationCode,
  ).catch(() => {});
  return "signedIn";
}
