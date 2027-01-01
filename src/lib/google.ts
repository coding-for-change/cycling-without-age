import { requireRawNonce, type IdTokenCheck } from "@/lib/id-token-nonce";
import { logger } from "@/lib/observability/logger";

const GOOGLE_CLIENT_ID = /^[a-z0-9-]+\.apps\.googleusercontent\.com$/i;

/** Public identifiers: the sign-in screen may get these, never the secret. */
export type GoogleClientIds = {
  web: string;
  ios: string | null;
};

export type GoogleCredentials = {
  clientIds: GoogleClientIds;
  clientSecret: string;
};

export function readGoogleCredentials(
  env: Record<string, string | undefined> = process.env,
): GoogleCredentials | null {
  const web = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (!web || !clientSecret) return null;

  return {
    clientIds: { web, ios: readIosClientId(env.GOOGLE_IOS_CLIENT_ID) },
    clientSecret,
  };
}

/**
 * The iOS app turns the client ID into the URL scheme Google redirects to, so
 * it must be `<id>.apps.googleusercontent.com` with nothing but letters,
 * digits and dashes in `<id>`. Anything else turns Google off in the iOS app
 * instead of failing inside Google's sign-in page or crashing the app.
 */
function readIosClientId(value: string | undefined) {
  const clientId = value?.trim();
  if (!clientId) return null;
  if (GOOGLE_CLIENT_ID.test(clientId)) return clientId;

  logger.error(
    { event: "auth.google_ios_client_id_invalid" },
    "GOOGLE_IOS_CLIENT_ID is not a Google client ID (<id>.apps.googleusercontent.com)",
  );
  return null;
}

export const googleCredentials = readGoogleCredentials();

/**
 * ID tokens from the Android app carry the website's client ID (Credential
 * Manager asks for it), those from the iOS app the iOS client ID, so both are
 * accepted. The website's comes first: better-auth starts the web redirect
 * with the first one.
 */
export const googleProviderOptions = <Context>(
  credentials: GoogleCredentials,
  checkIdToken?: IdTokenCheck<Context>,
) => {
  const { web, ios } = credentials.clientIds;
  return {
    clientId: ios ? [web, ios] : [web],
    clientSecret: credentials.clientSecret,
    ...(checkIdToken ? { verifyIdToken: requireRawNonce(checkIdToken) } : {}),
  };
};
