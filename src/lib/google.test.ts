import { googleProviderOptions, readGoogleCredentials } from "./google";

jest.mock("@/lib/observability/logger", () => ({
  logger: { error: jest.fn() },
}));

const env = {
  GOOGLE_CLIENT_ID: "web.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "secret",
  GOOGLE_IOS_CLIENT_ID: "ios.apps.googleusercontent.com",
};

describe("Google credentials", () => {
  it("stay off without the website's client ID or secret", () => {
    expect(readGoogleCredentials({ ...env, GOOGLE_CLIENT_ID: "" })).toBeNull();
    expect(
      readGoogleCredentials({ ...env, GOOGLE_CLIENT_SECRET: "" }),
    ).toBeNull();
  });

  it("work without an iOS client ID, which only the iOS app needs", () => {
    expect(
      readGoogleCredentials({ ...env, GOOGLE_IOS_CLIENT_ID: "" })?.clientIds,
    ).toEqual({ web: "web.apps.googleusercontent.com", ios: null });
  });

  it.each([
    "com.example.app",
    "a/b.apps.googleusercontent.com",
    "a:b.apps.googleusercontent.com",
    ".apps.googleusercontent.com",
    "ios.apps.googleusercontent.com.evil.example",
  ])("leave Google off in the iOS app for the client ID %s", (clientId) => {
    expect(
      readGoogleCredentials({ ...env, GOOGLE_IOS_CLIENT_ID: clientId })
        ?.clientIds.ios,
    ).toBeNull();
  });

  it("accept a client ID as Google issues it", () => {
    const clientId = "123456789012-abc123def456.apps.googleusercontent.com";
    expect(
      readGoogleCredentials({ ...env, GOOGLE_IOS_CLIENT_ID: clientId })
        ?.clientIds.ios,
    ).toBe(clientId);
  });
});

describe("the Google provider options", () => {
  const credentials = readGoogleCredentials(env)!;

  it("accept ID tokens for the website and the iOS app, the website first", () => {
    expect(googleProviderOptions(credentials).clientId).toEqual([
      "web.apps.googleusercontent.com",
      "ios.apps.googleusercontent.com",
    ]);
  });

  it("accept only the website's tokens while there is no iOS client", () => {
    const withoutIos = readGoogleCredentials({
      ...env,
      GOOGLE_IOS_CLIENT_ID: "",
    })!;
    expect(googleProviderOptions(withoutIos).clientId).toEqual([
      "web.apps.googleusercontent.com",
    ]);
  });

  it("only replace better-auth's token check when given one", () => {
    expect(googleProviderOptions(credentials)).not.toHaveProperty(
      "verifyIdToken",
    );
    expect(googleProviderOptions(credentials, async () => true)).toHaveProperty(
      "verifyIdToken",
    );
  });

  it("refuse an ID token without a nonce", async () => {
    const { verifyIdToken } = googleProviderOptions(
      credentials,
      async () => true,
    );
    await expect(verifyIdToken!("token", undefined)).resolves.toBe(false);
  });
});
