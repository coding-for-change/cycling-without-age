import { createHash } from "node:crypto";
import { authClient } from "@/lib/auth-client";
import { authorizeWithGoogle } from "@/lib/native/google-sign-in";
import {
  googleSignInMode,
  redirectToGoogle,
  signInWithGoogleInApp,
} from "./sign-in-with-google";

jest.mock("@/lib/auth-client", () => ({
  authClient: { signIn: { social: jest.fn() } },
}));
jest.mock("@/lib/native/google-sign-in", () => ({
  authorizeWithGoogle: jest.fn(),
}));

const social = authClient.signIn.social as jest.Mock;
const authorize = authorizeWithGoogle as jest.Mock;

const clientIds = { web: "web-client", ios: "ios-client" };

beforeEach(() => {
  jest.clearAllMocks();
  social.mockResolvedValue({ error: null });
  authorize.mockResolvedValue({ idToken: "id-token" });
});

describe("googleSignInMode", () => {
  it.each([
    { inApp: false, nativeAvailable: false, mode: "redirect" },
    { inApp: true, nativeAvailable: true, mode: "native" },
    { inApp: true, nativeAvailable: false, mode: "hidden" },
  ])(
    "is $mode when inApp is $inApp and the native sign-in available is $nativeAvailable",
    ({ inApp, nativeAvailable, mode }) => {
      expect(googleSignInMode({ inApp, nativeAvailable })).toBe(mode);
    },
  );
});

describe("signing in with Google on the website", () => {
  it("redirects to Google and comes back to onboarding", async () => {
    await expect(redirectToGoogle()).resolves.toBe("redirecting");
    expect(social).toHaveBeenCalledWith({
      provider: "google",
      callbackURL: "/onboarding",
      errorCallbackURL: "/sign-in",
    });
  });

  it("fails when better-auth cannot start the redirect", async () => {
    social.mockResolvedValue({ error: { status: 500 } });
    await expect(redirectToGoogle()).resolves.toBe("failed");
  });
});

describe("signing in with Google in the apps", () => {
  it("gives Google the SHA-256 of the nonce and better-auth the raw nonce", async () => {
    await expect(signInWithGoogleInApp(clientIds)).resolves.toBe("signedIn");

    const [ids, hashed] = authorize.mock.calls[0];
    const { provider, idToken } = social.mock.calls[0][0];
    expect(ids).toBe(clientIds);
    expect(provider).toBe("google");
    expect(idToken.token).toBe("id-token");
    expect(hashed).toBe(
      createHash("sha256").update(idToken.nonce).digest("hex"),
    );
  });

  it("uses a new nonce every time", async () => {
    await signInWithGoogleInApp(clientIds);
    await signInWithGoogleInApp(clientIds);

    const [first, second] = social.mock.calls.map(
      ([{ idToken }]) => idToken.nonce,
    );
    expect(first).not.toBe(second);
  });

  it("is canceled quietly when the sign-in is dismissed", async () => {
    authorize.mockRejectedValue({ code: "CANCELED" });

    await expect(signInWithGoogleInApp(clientIds)).resolves.toBe("canceled");
    expect(social).not.toHaveBeenCalled();
  });

  it("fails when the native sign-in fails", async () => {
    authorize.mockRejectedValue({ code: "FAILED" });
    await expect(signInWithGoogleInApp(clientIds)).resolves.toBe("failed");
  });

  it("says so when the account is suspended", async () => {
    social.mockResolvedValue({ error: { status: 403, code: "BANNED_USER" } });
    await expect(signInWithGoogleInApp(clientIds)).resolves.toBe("suspended");
  });

  it("fails when better-auth refuses the ID token", async () => {
    social.mockResolvedValue({ error: { status: 401 } });
    await expect(signInWithGoogleInApp(clientIds)).resolves.toBe("failed");
  });
});
