import { NextRequest } from "next/server";
import { chapters } from "@/features/chapters";
import { getSession } from "@/lib/auth-guards";
import { JOIN_PRESET_COOKIE } from "@/lib/join-preset";
import { GET } from "./route";

jest.mock("@/features/chapters", () => ({
  chapters: { getChapterBySlug: jest.fn() },
}));
jest.mock("@/lib/auth-guards", () => ({ getSession: jest.fn() }));
jest.mock("next/headers", () => ({ cookies: jest.fn() }));

const chapterBySlug = chapters.getChapterBySlug as jest.Mock;
const session = getSession as jest.Mock;

const BIND_ADDRESS = "https://0.0.0.0:3000";

const call = (slug: string, headers: Record<string, string> = {}) =>
  GET(new NextRequest(`${BIND_ADDRESS}/join/${slug}/start`, { headers }), {
    params: Promise.resolve({ slug }),
  });

beforeEach(() => {
  jest.clearAllMocks();
  chapterBySlug.mockResolvedValue({ id: "chapter_1", slug: "teglporten" });
  session.mockResolvedValue(null);
});

describe("GET /join/[slug]/start", () => {
  it("sends a visitor to sign-in on the host they came from, not the bind address", async () => {
    const response = await call("teglporten");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/sign-in");
  });

  it("remembers the chapter for the onboarding that follows", async () => {
    const response = await call("teglporten", { "sec-fetch-dest": "document" });
    expect(response.cookies.get(JOIN_PRESET_COOKIE)?.value).toBe("chapter_1|");
  });

  it("leaves the cookie alone for a prefetch", async () => {
    const response = await call("teglporten", { "sec-fetch-dest": "empty" });
    expect(response.headers.get("location")).toBe("/sign-in");
    expect(response.cookies.get(JOIN_PRESET_COOKIE)).toBeUndefined();
  });

  it("sends a signed-in visitor to onboarding", async () => {
    session.mockResolvedValue({ user: { id: "user_1" } });
    const response = await call("teglporten");
    expect(response.headers.get("location")).toBe("/onboarding");
  });

  it("returns to the join page of a chapter it does not know", async () => {
    chapterBySlug.mockResolvedValue(null);
    const response = await call("no such");
    expect(response.headers.get("location")).toBe("/join/no%20such");
    expect(response.cookies.get(JOIN_PRESET_COOKIE)).toBeUndefined();
  });
});
