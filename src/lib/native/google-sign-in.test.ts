import { authorizeWithGoogle, isGoogleSignInAvailable } from "./google-sign-in";

const platform = jest.fn();
const pluginAvailable = jest.fn();
const authorize = jest.fn();

jest.mock("@capacitor/core", () => ({
  Capacitor: {
    getPlatform: () => platform(),
    isPluginAvailable: () => pluginAvailable(),
  },
  registerPlugin: () => ({
    authorize: (options: unknown) => authorize(options),
  }),
}));

const clientIds = { web: "web-client", ios: "ios-client" };

beforeEach(() => {
  jest.clearAllMocks();
  pluginAvailable.mockReturnValue(true);
});

describe("isGoogleSignInAvailable", () => {
  it.each(["ios", "android"])(
    "is available in a %s app that has the plugin",
    (name) => {
      platform.mockReturnValue(name);
      expect(isGoogleSignInAvailable(clientIds)).toBe(true);
    },
  );

  it("is unavailable in an app build from before the plugin", () => {
    platform.mockReturnValue("android");
    pluginAvailable.mockReturnValue(false);
    expect(isGoogleSignInAvailable(clientIds)).toBe(false);
  });

  it("is unavailable in the iOS app while there is no iOS client ID", () => {
    platform.mockReturnValue("ios");
    expect(isGoogleSignInAvailable({ ...clientIds, ios: null })).toBe(false);
  });

  it("is unavailable on the web, which signs in with a redirect", () => {
    platform.mockReturnValue("web");
    expect(isGoogleSignInAvailable(clientIds)).toBe(false);
  });
});

describe("authorizeWithGoogle", () => {
  it("signs in as the iOS client in the iOS app", async () => {
    platform.mockReturnValue("ios");
    await authorizeWithGoogle(clientIds, "hashed");
    expect(authorize).toHaveBeenCalledWith({
      clientId: "ios-client",
      nonce: "hashed",
    });
  });

  it("asks for a token for the website's client in the Android app", async () => {
    platform.mockReturnValue("android");
    await authorizeWithGoogle(clientIds, "hashed");
    expect(authorize).toHaveBeenCalledWith({
      clientId: "web-client",
      nonce: "hashed",
    });
  });
});
