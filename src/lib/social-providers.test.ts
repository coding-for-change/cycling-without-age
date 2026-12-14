import { createHash, generateKeyPairSync, randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import {
  exportJWK,
  exportSPKI,
  generateKeyPair,
  SignJWT,
  type CryptoKey,
  type JWK,
  type JWTPayload,
} from "jose";
import type { AppleCredentials } from "@/lib/apple";
import type { GoogleClientIds } from "@/lib/google";
import { NATIVE_APP } from "@/lib/native-app";
import { appleWithRawNonce, googleWithRawNonce } from "@/lib/social-providers";

jest.mock("@/lib/observability/logger", () => ({
  logger: { error: jest.fn() },
}));

const GOOGLE_KEYS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const APPLE_KEYS_URL = "https://appleid.apple.com/auth/keys";

const WEB_CLIENT = "web.apps.googleusercontent.com";
const IOS_CLIENT = "ios.apps.googleusercontent.com";
const CLIENT_SECRET = "google-client-secret-that-stays-on-the-server";
const CLIENT_IDS: GoogleClientIds = { web: WEB_CLIENT, ios: IOS_CLIENT };

const RIDER = {
  sub: "google-user-1",
  email: "rider@example.com",
  name: "Rita Rider",
};

type SigningKey = { kid: string; privateKey: CryptoKey; publicKey: CryptoKey };
type IdTokenBody = {
  token: string;
  nonce?: string;
  user?: { email?: string };
};
type Database = Record<string, Record<string, unknown>[]>;

let google: SigningKey;
let attacker: SigningKey;
let apple: SigningKey;
const publishedKeys = new Map<string, JWK[]>();
const realFetch = global.fetch;

const signingKey = async (kid: string): Promise<SigningKey> => ({
  kid,
  ...(await generateKeyPair("RS256")),
});

const jwkOf = async ({ kid, publicKey }: SigningKey): Promise<JWK> => ({
  ...(await exportJWK(publicKey)),
  kid,
  alg: "RS256",
  use: "sig",
});

beforeAll(async () => {
  google = await signingKey("google-key");
  attacker = await signingKey("attacker-key");
  apple = await signingKey("apple-key");
  publishedKeys.set(GOOGLE_KEYS_URL, [await jwkOf(google)]);
  publishedKeys.set(APPLE_KEYS_URL, [await jwkOf(apple)]);

  global.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    const keys = publishedKeys.get(url);
    if (!keys) throw new Error(`No request may leave the test: ${url}`);
    return Response.json({ keys });
  }) as typeof fetch;
});

afterAll(() => {
  global.fetch = realFetch;
});

const now = () => Math.floor(Date.now() / 1000);
const sha256Hex = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const base64url = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const googleClaims = (rawNonce: string, overrides: JWTPayload = {}) => ({
  iss: "https://accounts.google.com",
  aud: WEB_CLIENT,
  sub: RIDER.sub,
  email: RIDER.email,
  email_verified: true,
  name: RIDER.name,
  nonce: sha256Hex(rawNonce),
  iat: now(),
  exp: now() + 3600,
  ...overrides,
});

const without = (claims: JWTPayload, name: string): JWTPayload =>
  Object.fromEntries(Object.entries(claims).filter(([key]) => key !== name));

const signed = (claims: JWTPayload, key: SigningKey = google) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: key.kid })
    .sign(key.privateKey);

const unsigned = (claims: JWTPayload) =>
  `${base64url({ alg: "none", kid: google.kid })}.${base64url(claims)}.`;

const hmacWithGooglesPublicKey = async (claims: JWTPayload) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256", kid: google.kid })
    .sign(new TextEncoder().encode(await exportSPKI(google.publicKey)));

const withClaimsSwapped = (token: string, claims: JWTPayload) => {
  const [header, , signature] = token.split(".");
  return [header, base64url(claims), signature].join(".");
};

const appleCredentials: AppleCredentials = {
  servicesId: "com.codingforchange.cwa.web",
  teamId: NATIVE_APP.iosTeamId,
  keyId: "APPLEKEY01",
  privateKey: generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey,
};

function startAuth(clientIds: GoogleClientIds = CLIENT_IDS) {
  const database: Database = {
    user: [],
    session: [],
    account: [],
    verification: [],
  };
  const auth = betterAuth({
    baseURL: "http://localhost:3000",
    secret: "a-test-secret-that-is-long-enough",
    database: memoryAdapter(database),
    logger: { disabled: true },
    socialProviders: {
      google: googleWithRawNonce({ clientIds, clientSecret: CLIENT_SECRET }),
      apple: appleWithRawNonce(appleCredentials),
    },
  });
  const signInWithIdToken = (
    idToken: IdTokenBody,
    provider: "google" | "apple" = "google",
  ) =>
    auth.api.signInSocial({
      body: { provider, idToken },
      asResponse: true,
    });
  return { auth, database, signInWithIdToken };
}

let server: ReturnType<typeof startAuth>;
let rawNonce: string;

beforeEach(() => {
  server = startAuth();
  rawNonce = randomUUID();
});

const sessionCookie = (response: Response) =>
  response.headers.get("set-cookie") ?? "";

async function expectSignedIn(response: Response) {
  expect(response.status).toBe(200);
  expect(sessionCookie(response)).toContain("better-auth.session_token=");
  expect(server.database.session).toHaveLength(1);
}

function expectRefused(response: Response) {
  expect(response.status).toBe(401);
  expect(sessionCookie(response)).not.toContain("session_token");
  expect(server.database.session).toEqual([]);
  expect(server.database.account).toEqual([]);
}

describe("Google ID tokens from the apps", () => {
  it("sign in the Android app, whose tokens carry the website's client ID", async () => {
    const response = await server.signInWithIdToken({
      token: await signed(googleClaims(rawNonce)),
      nonce: rawNonce,
    });

    await expectSignedIn(response);
    expect(server.database.user).toEqual([
      expect.objectContaining({ email: RIDER.email, emailVerified: true }),
    ]);
    expect(server.database.account).toEqual([
      expect.objectContaining({ providerId: "google", accountId: RIDER.sub }),
    ]);
  });

  it("sign in the iOS app, whose tokens carry the iOS client ID", async () => {
    const response = await server.signInWithIdToken({
      token: await signed(googleClaims(rawNonce, { aud: IOS_CLIENT })),
      nonce: rawNonce,
    });

    await expectSignedIn(response);
  });

  it("reach the same person whichever app they sign in from", async () => {
    const otherNonce = randomUUID();
    await server.signInWithIdToken({
      token: await signed(googleClaims(rawNonce)),
      nonce: rawNonce,
    });
    await server.signInWithIdToken({
      token: await signed(googleClaims(otherNonce, { aud: IOS_CLIENT })),
      nonce: otherNonce,
    });

    expect(server.database.user).toHaveLength(1);
    expect(server.database.account).toHaveLength(1);
    expect(server.database.session).toHaveLength(2);
  });

  it("take the person from the signed token, never from the request body", async () => {
    const response = await server.signInWithIdToken({
      token: await signed(googleClaims(rawNonce)),
      nonce: rawNonce,
      user: { email: "someone-else@example.com" },
    });

    await expectSignedIn(response);
    expect(server.database.user).toEqual([
      expect.objectContaining({ email: RIDER.email }),
    ]);
  });

  it("are refused with the iOS client ID while the server has no iOS client", async () => {
    server = startAuth({ web: WEB_CLIENT, ios: null });

    const response = await server.signInWithIdToken({
      token: await signed(googleClaims(rawNonce, { aud: IOS_CLIENT })),
      nonce: rawNonce,
    });

    expectRefused(response);
  });

  const refused: [string, (raw: string) => Promise<IdTokenBody>][] = [
    [
      "no nonce comes with it",
      async (raw) => ({ token: await signed(googleClaims(raw)) }),
    ],
    [
      "its own nonce claim is sent back, as anyone holding a leaked token could",
      async (raw) => ({
        token: await signed(googleClaims(raw)),
        nonce: sha256Hex(raw),
      }),
    ],
    [
      "the nonce belongs to another sign-in",
      async (raw) => ({
        token: await signed(googleClaims(raw)),
        nonce: randomUUID(),
      }),
    ],
    [
      "it has no nonce claim",
      async (raw) => ({
        token: await signed(without(googleClaims(raw), "nonce")),
        nonce: raw,
      }),
    ],
    [
      "Google issued it to another app",
      async (raw) => ({
        token: await signed(
          googleClaims(raw, { aud: "other-app.apps.googleusercontent.com" }),
        ),
        nonce: raw,
      }),
    ],
    [
      "Google did not issue it",
      async (raw) => ({
        token: await signed(googleClaims(raw, { iss: "https://evil.example" })),
        nonce: raw,
      }),
    ],
    [
      "it has expired",
      async (raw) => ({
        token: await signed(
          googleClaims(raw, { iat: now() - 7200, exp: now() - 3600 }),
        ),
        nonce: raw,
      }),
    ],
    [
      "it was issued more than an hour ago",
      async (raw) => ({
        token: await signed(
          googleClaims(raw, { iat: now() - 3700, exp: now() + 3600 }),
        ),
        nonce: raw,
      }),
    ],
    [
      "another key signed it",
      async (raw) => ({
        token: await signed(googleClaims(raw), attacker),
        nonce: raw,
      }),
    ],
    [
      "another key signed it under Google's key ID",
      async (raw) => ({
        token: await signed(googleClaims(raw), {
          ...attacker,
          kid: google.kid,
        }),
        nonce: raw,
      }),
    ],
    [
      "it is not signed at all (alg none)",
      async (raw) => ({ token: unsigned(googleClaims(raw)), nonce: raw }),
    ],
    [
      "it is signed with HS256 using Google's public key as the secret",
      async (raw) => ({
        token: await hmacWithGooglesPublicKey(googleClaims(raw)),
        nonce: raw,
      }),
    ],
    [
      "its claims were changed after Google signed it",
      async (raw) => ({
        token: withClaimsSwapped(
          await signed(googleClaims(raw)),
          googleClaims(raw, { email: "someone-else@example.com" }),
        ),
        nonce: raw,
      }),
    ],
    ["it is not a JWT", async (raw) => ({ token: "not-a-jwt", nonce: raw })],
    ["it is empty", async (raw) => ({ token: "", nonce: raw })],
  ];

  it.each(refused)("are refused when %s", async (_, idTokenFor) => {
    const response = await server.signInWithIdToken(await idTokenFor(rawNonce));

    expectRefused(response);
    expect(server.database.user).toEqual([]);
  });
});

describe("a Google sign-in for an email that already has an account", () => {
  const createLocalUser = async (emailVerified: boolean) => {
    const context = await server.auth.$context;
    return context.internalAdapter.createUser(
      { email: RIDER.email, name: RIDER.name, emailVerified },
      { method: "email-otp" },
    );
  };

  it("is refused when Google has not verified the email", async () => {
    await createLocalUser(true);

    const response = await server.signInWithIdToken({
      token: await signed(googleClaims(rawNonce, { email_verified: false })),
      nonce: rawNonce,
    });

    expectRefused(response);
  });

  it("is refused when the existing account never verified its email", async () => {
    await createLocalUser(false);

    const response = await server.signInWithIdToken({
      token: await signed(googleClaims(rawNonce)),
      nonce: rawNonce,
    });

    expectRefused(response);
  });

  it("links to the account when both sides verified the email", async () => {
    const localUser = await createLocalUser(true);

    const response = await server.signInWithIdToken({
      token: await signed(googleClaims(rawNonce)),
      nonce: rawNonce,
    });

    await expectSignedIn(response);
    expect(server.database.user).toHaveLength(1);
    expect(server.database.account).toEqual([
      expect.objectContaining({ providerId: "google", userId: localUser.id }),
    ]);
  });
});

describe("Google sign-in on the website", () => {
  it("still redirects to Google with the website's client ID and PKCE", async () => {
    const response = await server.auth.api.signInSocial({
      body: { provider: "google", callbackURL: "/onboarding" },
      asResponse: true,
    });
    const authorize = new URL((await response.json()).url);

    expect(`${authorize.origin}${authorize.pathname}`).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    expect(authorize.searchParams.get("client_id")).toBe(WEB_CLIENT);
    expect(authorize.searchParams.get("code_challenge_method")).toBe("S256");
  });
});

it("never sends the Google client secret back", async () => {
  const responses = [
    await server.auth.api.signInSocial({
      body: { provider: "google", callbackURL: "/onboarding" },
      asResponse: true,
    }),
    await server.signInWithIdToken({
      token: await signed(googleClaims(rawNonce)),
      nonce: rawNonce,
    }),
    await server.signInWithIdToken({ token: "not-a-jwt", nonce: rawNonce }),
  ];

  for (const response of responses) {
    const headers = JSON.stringify([...response.headers]);
    expect(`${headers}${await response.text()}`).not.toContain(CLIENT_SECRET);
  }
});

describe("Apple identity tokens from the iOS app", () => {
  const appleClaims = (raw: string) => ({
    iss: "https://appleid.apple.com",
    aud: NATIVE_APP.bundleId,
    sub: "apple-user-1",
    email: "rider@privaterelay.appleid.com",
    email_verified: "true",
    nonce: sha256Hex(raw),
    iat: now(),
    exp: now() + 600,
  });

  it("sign in with the raw nonce", async () => {
    const response = await server.signInWithIdToken(
      { token: await signed(appleClaims(rawNonce), apple), nonce: rawNonce },
      "apple",
    );

    await expectSignedIn(response);
  });

  it("are refused when their own nonce claim is sent back", async () => {
    const response = await server.signInWithIdToken(
      {
        token: await signed(appleClaims(rawNonce), apple),
        nonce: sha256Hex(rawNonce),
      },
      "apple",
    );

    expectRefused(response);
  });
});
