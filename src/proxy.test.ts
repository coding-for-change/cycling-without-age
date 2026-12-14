import { NextRequest } from "next/server";
import { NATIVE_UA } from "@/lib/device";
import { LOCALE_COOKIE } from "@/lib/i18n/locales";
import { NEXT_COOKIE } from "@/lib/redirects";
import { proxy } from "@/proxy";

jest.mock("better-auth/cookies", () => ({
  getSessionCookie: (request: NextRequest) =>
    request.cookies.get("session")?.value ?? null,
}));

const ORIGIN = "https://cwa.test";
const SESSION = "session=token";

const visit = (path: string, headers: Record<string, string> = {}) =>
  proxy(new NextRequest(`${ORIGIN}${path}`, { headers }));

const locationOf = (response: Response) => {
  const location = response.headers.get("location");
  if (!location) return null;
  const { pathname, search } = new URL(location);
  return pathname + search;
};

describe("proxy at the root", () => {
  it("sends a signed-out browser to the welcome screen", () => {
    expect(locationOf(visit("/"))).toBe("/welcome");
  });

  it("sends the signed-out native shell to the welcome screen", () => {
    expect(
      locationOf(visit("/", { "user-agent": `Mozilla/5.0 ${NATIVE_UA}` })),
    ).toBe("/welcome");
  });

  it("sends a session on to onboarding", () => {
    expect(locationOf(visit("/", { cookie: SESSION }))).toBe("/onboarding");
  });

  it("carries the query string along", () => {
    expect(locationOf(visit("/?utm_source=poster"))).toBe(
      "/welcome?utm_source=poster",
    );
  });

  it("stores a forced locale before it redirects", () => {
    const response = visit("/?lang=de");
    expect(locationOf(response)).toBe("/");
    expect(response.cookies.get(LOCALE_COOKIE)?.value).toBe("de");
  });
});

describe("proxy below the root", () => {
  it("lets a signed-out visitor through to sign-in and parks the destination", () => {
    const response = visit("/sign-in?next=%2Fpilot");
    expect(locationOf(response)).toBeNull();
    expect(response.cookies.get(NEXT_COOKIE)?.value).toBe("/pilot");
  });

  it("forwards a session that lands on sign-in with a destination", () => {
    expect(
      locationOf(visit("/sign-in?next=%2Fpilot", { cookie: SESSION })),
    ).toBe("/onboarding");
  });
});
