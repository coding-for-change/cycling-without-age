import { auth } from "@/lib/auth";
import { chapters } from "@/features/chapters";
import { admins } from "@/features/admins";
import { profile } from "@/features/profile";
import {
  canReadFile,
  getHighestRole,
  getSession,
  homeOf,
  perspectiveViewerSession,
  requireAdminScope,
  requireAuth,
  requireCatalogueOwner,
  requireChapterAdmin,
  requireChapterRole,
  requireCountryAdmin,
  requireCountryAdminOfChapter,
  readNextPath,
  requirePerspective,
  requireSuperAdmin,
  requireSuperAdminStepUp,
} from "@/lib/auth-guards";
import { isTranslatorMode } from "@/lib/i18n/translator-mode";
import { NEXT_COOKIE } from "@/lib/redirects";
import type { Access, FileReadRule } from "@/lib/access";

jest.mock("react", () => ({
  ...jest.requireActual("react"),
  cache: (fn: unknown) => fn,
}));
const requestHeaders = new Headers();
const requestCookies = new Map<string, string>();

jest.mock("next/headers", () => ({
  headers: async () => requestHeaders,
  cookies: async () => ({
    get: (name: string) => {
      const value = requestCookies.get(name);
      return value === undefined ? undefined : { name, value };
    },
  }),
}));
jest.mock("next/cache", () => ({ cacheLife: jest.fn(), cacheTag: jest.fn() }));
jest.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  forbidden: () => {
    throw new Error("FORBIDDEN");
  },
}));
jest.mock("@/lib/auth", () => ({
  auth: { api: { getSession: jest.fn() } },
}));
jest.mock("@/features/profile", () => ({
  profile: {
    countPasskeys: jest.fn(),
    sessionPasskeyVerifiedAt: jest.fn(),
    isSuspended: jest.fn(async () => false),
  },
}));
jest.mock("@/lib/i18n/translator-mode", () => ({
  isTranslatorMode: jest.fn(() => false),
}));
jest.mock("@/features/admins", () => ({
  admins: { isSuperadmin: jest.fn() },
}));
jest.mock("@/features/chapters", () => ({
  chapters: {
    getChapterCountryId: jest.fn(),
    listCountryScopes: jest.fn(),
    listChapterScopes: jest.fn(),
  },
}));

const getSessionMock = auth.api.getSession as unknown as jest.Mock;
const translatorMode = isTranslatorMode as jest.Mock;
const countPasskeys = profile.countPasskeys as jest.Mock;
const getChapterCountryId = chapters.getChapterCountryId as jest.Mock;
const listCountryScopes = chapters.listCountryScopes as jest.Mock;
const listChapterScopes = chapters.listChapterScopes as jest.Mock;

const DE = "country-de";
const DK = "country-dk";
const BERLIN = "chapter-berlin";
const AARHUS = "chapter-aarhus";
const UNKNOWN = "chapter-ghost";

const COUNTRY_ROWS = [
  { id: DE, code: "DE", name: "Deutschland", createdAt: new Date(0) },
  { id: DK, code: "DK", name: "Danmark", createdAt: new Date(0) },
];
const CHAPTER_ROWS = [
  {
    id: BERLIN,
    slug: "berlin",
    name: "Berlin",
    countryId: DE,
    city: "Berlin",
    latitude: 52.5,
    longitude: 13.4,
  },
  {
    id: AARHUS,
    slug: "aarhus",
    name: "Aarhus",
    countryId: DK,
    city: "Aarhus",
    latitude: 56.2,
    longitude: 10.2,
  },
];
const BERLIN_SCOPE = {
  id: BERLIN,
  slug: "berlin",
  name: "Berlin",
  countryId: DE,
};
const AARHUS_SCOPE = {
  id: AARHUS,
  slug: "aarhus",
  name: "Aarhus",
  countryId: DK,
};
const DE_SCOPE = { id: DE, code: "DE", name: "Deutschland" };

const signedInAs = (access: Partial<Access>, passkeys = 1) => {
  countPasskeys.mockResolvedValue(passkeys);
  return getSessionMock.mockResolvedValue({
    user: { id: "u1" },
    session: { id: "s1" },
    access: { role: null, countryAdminOf: [], memberships: [], ...access },
  });
};

const sessionWith = (access: Partial<Access>) => ({
  access: { role: null, countryAdminOf: [], memberships: [], ...access },
});

const denied = (run: () => Promise<unknown>) =>
  expect(run()).rejects.toThrow("FORBIDDEN");

const sentToSignIn = (run: () => Promise<unknown>) =>
  expect(run()).rejects.toThrow("REDIRECT:/sign-in");

const redirectedTo = async (run: () => Promise<unknown>) => {
  try {
    await run();
  } catch (error) {
    return (error as Error).message.replace("REDIRECT:", "");
  }
  return "<no redirect>";
};

beforeEach(() => {
  jest.clearAllMocks();
  requestHeaders.delete("x-pathname");
  requestCookies.clear();
  getChapterCountryId.mockImplementation(async (id: string) =>
    id === BERLIN ? DE : id === AARHUS ? DK : null,
  );
  listCountryScopes.mockResolvedValue(COUNTRY_ROWS);
  listChapterScopes.mockResolvedValue(CHAPTER_ROWS);
});

describe("a visitor who is not signed in", () => {
  beforeEach(() => getSessionMock.mockResolvedValue(null));

  it("gets null from getSession without redirecting", async () => {
    await expect(getSession()).resolves.toBeNull();
  });

  it("cannot reach anything behind a guard", async () => {
    await sentToSignIn(requireAuth);
    await sentToSignIn(requireSuperAdmin);
    await sentToSignIn(() => requireCountryAdmin(DE));
    await sentToSignIn(() => requireChapterAdmin(BERLIN));
    await sentToSignIn(() => requireChapterRole(BERLIN, "passenger"));
    await sentToSignIn(requireAdminScope);
  });
});

describe("someone suspended whose cookie is still valid", () => {
  const isSuspended = profile.isSuspended as jest.Mock;
  beforeEach(() => {
    signedInAs({ role: "superadmin" });
    isSuspended.mockResolvedValue(true);
  });
  afterEach(() => isSuspended.mockResolvedValue(false));

  it("counts as signed out behind every guard", async () => {
    await expect(getSession()).resolves.toBeNull();
    await sentToSignIn(requireAuth);
    await sentToSignIn(requireSuperAdmin);
    await sentToSignIn(requireAdminScope);
  });
});

describe("a user who just signed up (no roles yet)", () => {
  beforeEach(() => signedInAs({}));

  it("passes requireAuth", async () => {
    await expect(requireAuth()).resolves.toMatchObject({ user: { id: "u1" } });
  });

  it("has no role to report", async () => {
    expect(getHighestRole(await requireAuth())).toBeNull();
  });

  it("cannot administrate anything", async () => {
    await denied(requireSuperAdmin);
    await denied(() => requireCountryAdmin(DE));
    await denied(() => requireChapterAdmin(BERLIN));
    await denied(() => requireChapterRole(BERLIN, "pilot"));
    await denied(() => requireChapterRole(BERLIN, "passenger"));
  });

  it("is sent to the dispatcher instead of the admin dashboard", async () => {
    expect(await redirectedTo(requireAdminScope)).toBe("/onboarding");
  });

  it("keeps the pilot perspective, having no home of its own", async () => {
    await expect(requirePerspective("pilot")).resolves.toBeTruthy();
    await expect(requirePerspective("passenger")).resolves.toBeTruthy();
  });
});

describe("a passenger of Aarhus", () => {
  beforeEach(() =>
    signedInAs({ memberships: [{ chapterId: AARHUS, roles: ["passenger"] }] }),
  );

  it("passes the passenger check for its own chapter", async () => {
    await expect(requireChapterRole(AARHUS, "passenger")).resolves.toBeTruthy();
  });

  it("cannot act as a pilot, nor in another chapter", async () => {
    await denied(() => requireChapterRole(AARHUS, "pilot"));
    await denied(() => requireChapterRole(BERLIN, "passenger"));
    await denied(() => requireChapterAdmin(AARHUS));
  });

  it("is sent to its own home instead of the admin dashboard", async () => {
    expect(await redirectedTo(requireAdminScope)).toBe("/passenger");
    expect(listChapterScopes).not.toHaveBeenCalled();
  });

  it("is sent home from a perspective that is not its own", async () => {
    await expect(requirePerspective("passenger")).resolves.toBeTruthy();
    expect(await redirectedTo(() => requirePerspective("pilot"))).toBe(
      "/passenger",
    );
  });
});

describe("a pilot of Berlin", () => {
  beforeEach(() =>
    signedInAs({ memberships: [{ chapterId: BERLIN, roles: ["pilot"] }] }),
  );

  it("passes the pilot check for Berlin", async () => {
    await expect(requireChapterRole(BERLIN, "pilot")).resolves.toBeTruthy();
  });

  it("cannot pilot another chapter or administrate its own", async () => {
    await denied(() => requireChapterRole(AARHUS, "pilot"));
    await denied(() => requireChapterAdmin(BERLIN));
    await denied(() => requireCountryAdmin(DE));
  });

  it("is sent to /pilot instead of the admin dashboard", async () => {
    expect(await redirectedTo(requireAdminScope)).toBe("/pilot");
    expect(listChapterScopes).not.toHaveBeenCalled();
  });

  it("is sent home from the passenger perspective", async () => {
    expect(await redirectedTo(() => requirePerspective("passenger"))).toBe(
      "/pilot",
    );
  });
});

describe("an admin of Berlin", () => {
  beforeEach(() =>
    signedInAs({ memberships: [{ chapterId: BERLIN, roles: ["admin"] }] }),
  );

  it("administrates Berlin without a country lookup", async () => {
    await expect(requireChapterAdmin(BERLIN)).resolves.toBeTruthy();
    expect(getChapterCountryId).not.toHaveBeenCalled();
  });

  it("satisfies any chapter role check for Berlin", async () => {
    await expect(requireChapterRole(BERLIN, "pilot")).resolves.toBeTruthy();
    await expect(requireChapterRole(BERLIN, "passenger")).resolves.toBeTruthy();
  });

  it("cannot administrate another chapter or its country", async () => {
    await denied(() => requireChapterAdmin(AARHUS));
    await denied(() => requireChapterRole(AARHUS, "pilot"));
    await denied(() => requireCountryAdmin(DE));
    await denied(requireSuperAdmin);
  });

  it("cannot edit its own chapter's record", async () => {
    await denied(() => requireCountryAdminOfChapter(BERLIN));
  });

  it("opens the admin dashboard scoped to Berlin alone", async () => {
    const { session, scope } = await requireAdminScope();
    expect(session.user.id).toBe("u1");
    expect(scope).toEqual({
      global: false,
      countries: [],
      chapters: [BERLIN_SCOPE],
      canSeeChapters: false,
      canSeeCountries: false,
      canCreateCountries: false,
      canDeleteAccounts: false,
      canSeeGlobalEvents: false,
    });
  });
});

describe("a country admin of Germany", () => {
  beforeEach(() => signedInAs({ countryAdminOf: [DE] }));

  it("administrates a German chapter it is not a member of", async () => {
    await expect(requireChapterAdmin(BERLIN)).resolves.toBeTruthy();
    expect(getChapterCountryId).toHaveBeenCalledWith(BERLIN);
  });

  it("satisfies chapter role checks in its own country", async () => {
    await expect(requireChapterRole(BERLIN, "pilot")).resolves.toBeTruthy();
  });

  it("cannot reach into another country", async () => {
    await denied(() => requireChapterAdmin(AARHUS));
    await denied(() => requireChapterRole(AARHUS, "pilot"));
    await denied(() => requireCountryAdmin(DK));
    await denied(requireSuperAdmin);
  });

  it("owns the German catalogue and its chapters, never the global one", async () => {
    await expect(
      requireCatalogueOwner({ scope: "country", countryId: DE }),
    ).resolves.toBeTruthy();
    await expect(
      requireCatalogueOwner({ scope: "chapter", chapterId: BERLIN }),
    ).resolves.toBeTruthy();
    await denied(() => requireCatalogueOwner({ scope: "global" }));
    await denied(() =>
      requireCatalogueOwner({ scope: "country", countryId: DK }),
    );
    await denied(() =>
      requireCatalogueOwner({ scope: "chapter", chapterId: AARHUS }),
    );
  });

  it("cannot administrate a chapter with no resolvable country", async () => {
    await denied(() => requireChapterAdmin(UNKNOWN));
  });

  it("edits the record of a chapter in its country, and of no other", async () => {
    await expect(requireCountryAdminOfChapter(BERLIN)).resolves.toBeTruthy();
    await denied(() => requireCountryAdminOfChapter(AARHUS));
    await denied(() => requireCountryAdminOfChapter(UNKNOWN));
  });

  it("opens the admin dashboard on Germany, without the countries view", async () => {
    const { scope } = await requireAdminScope();
    expect(scope).toEqual({
      global: false,
      countries: [DE_SCOPE],
      chapters: [BERLIN_SCOPE],
      canSeeChapters: true,
      canSeeCountries: false,
      canCreateCountries: false,
      canDeleteAccounts: false,
      canSeeGlobalEvents: false,
    });
  });
});

describe("a superadmin", () => {
  beforeEach(() => signedInAs({ role: "superadmin" }));

  it("passes every guard, in every country", async () => {
    await expect(requireSuperAdmin()).resolves.toBeTruthy();
    await expect(requireCountryAdmin(DK)).resolves.toBeTruthy();
    await expect(requireChapterAdmin(AARHUS)).resolves.toBeTruthy();
    await expect(requireChapterRole(AARHUS, "pilot")).resolves.toBeTruthy();
  });

  it("administrates even a chapter with no resolvable country", async () => {
    await expect(requireChapterAdmin(UNKNOWN)).resolves.toBeTruthy();
  });

  it("opens the admin dashboard on everything", async () => {
    const { scope } = await requireAdminScope();
    expect(scope).toEqual({
      global: true,
      countries: [DE_SCOPE, { id: DK, code: "DK", name: "Danmark" }],
      chapters: [BERLIN_SCOPE, AARHUS_SCOPE],
      canSeeChapters: true,
      canSeeCountries: true,
      canCreateCountries: true,
      canDeleteAccounts: true,
      canSeeGlobalEvents: true,
    });
  });
});

describe("coming back to where you were", () => {
  beforeEach(() => getSessionMock.mockResolvedValue(null));

  it("names the page they were on as the sign-in target", async () => {
    requestHeaders.set("x-pathname", "/join/muenchen/ride");
    expect(await redirectedTo(requireAuth)).toBe(
      "/sign-in?next=%2Fjoin%2Fmuenchen%2Fride",
    );
  });

  it("keeps the query string of that page", async () => {
    requestHeaders.set("x-pathname", "/admin/members?chapter=berlin");
    expect(await redirectedTo(requireAuth)).toBe(
      "/sign-in?next=%2Fadmin%2Fmembers%3Fchapter%3Dberlin",
    );
  });

  it("falls back to a bare sign-in when the header is not a safe path", async () => {
    requestHeaders.set("x-pathname", "//evil.com");
    expect(await redirectedTo(requireAuth)).toBe("/sign-in");
  });

  it("refuses to send anyone back into the flow they are already in", async () => {
    requestHeaders.set("x-pathname", "/sign-in/code");
    expect(await redirectedTo(requireAuth)).toBe("/sign-in");
  });

  it("reads the parked destination only when it is safe", async () => {
    requestCookies.set(NEXT_COOKIE, "/pilot");
    await expect(readNextPath()).resolves.toBe("/pilot");

    requestCookies.set(NEXT_COOKIE, "https://evil.com");
    await expect(readNextPath()).resolves.toBeNull();
  });
});

describe("homeOf", () => {
  it("answers with the home of the highest role", () => {
    expect(homeOf(sessionWith({ role: "superadmin" }))).toBe("/admin");
    expect(homeOf(sessionWith({ countryAdminOf: [DE] }))).toBe("/admin");
    expect(
      homeOf(
        sessionWith({ memberships: [{ chapterId: BERLIN, roles: ["pilot"] }] }),
      ),
    ).toBe("/pilot");
  });

  it("sends someone with no role at all to the dispatcher", () => {
    expect(homeOf(sessionWith({}))).toBe("/onboarding");
  });
});

describe("perspectiveViewerSession", () => {
  it("lets a guest look at the passenger home, and nowhere else", async () => {
    getSessionMock.mockResolvedValue(null);

    await expect(perspectiveViewerSession("passenger")).resolves.toBeNull();
    await sentToSignIn(() => perspectiveViewerSession("pilot"));
  });

  it("keeps a pilot on its own side of the shell", async () => {
    signedInAs({ memberships: [{ chapterId: BERLIN, roles: ["pilot"] }] });

    await expect(perspectiveViewerSession("pilot")).resolves.toMatchObject({
      user: { id: "u1" },
    });
    expect(
      await redirectedTo(() => perspectiveViewerSession("passenger")),
    ).toBe("/pilot");
  });
});

describe("the admin passkey gate", () => {
  it("sends an admin without a passkey to enrol one, before any query runs", async () => {
    signedInAs({ memberships: [{ chapterId: BERLIN, roles: ["admin"] }] }, 0);

    expect(await redirectedTo(requireAdminScope)).toBe(
      "/onboarding/passkey?required=1&next=%2Fadmin",
    );
    expect(await redirectedTo(() => requireChapterAdmin(BERLIN))).toBe(
      "/onboarding/passkey?required=1&next=%2Fadmin",
    );
    expect(listChapterScopes).not.toHaveBeenCalled();
  });

  it("comes back to the page the admin was actually on", async () => {
    signedInAs({ role: "superadmin" }, 0);
    requestHeaders.set("x-pathname", "/admin/countries");

    expect(await redirectedTo(requireSuperAdmin)).toBe(
      "/onboarding/passkey?required=1&next=%2Fadmin%2Fcountries",
    );
    expect(await redirectedTo(() => requireCountryAdmin(DE))).toBe(
      "/onboarding/passkey?required=1&next=%2Fadmin%2Fcountries",
    );
  });

  it("lets an enrolled admin through", async () => {
    signedInAs({ memberships: [{ chapterId: BERLIN, roles: ["admin"] }] });

    await expect(requireChapterAdmin(BERLIN)).resolves.toBeTruthy();
    await expect(requireAdminScope()).resolves.toBeTruthy();
  });

  it("never asks a pilot for one", async () => {
    signedInAs({ memberships: [{ chapterId: BERLIN, roles: ["pilot"] }] }, 0);

    await expect(requireChapterRole(BERLIN, "pilot")).resolves.toBeTruthy();
    expect(countPasskeys).not.toHaveBeenCalled();
  });

  describe("in the translation sandbox", () => {
    beforeEach(() => translatorMode.mockReturnValue(true));
    afterEach(() => translatorMode.mockReturnValue(false));

    it("lets an admin without a passkey through", async () => {
      signedInAs({ role: "superadmin" }, 0);

      await expect(requireSuperAdmin()).resolves.toBeTruthy();
      await expect(requireCountryAdmin(DE)).resolves.toBeTruthy();
      await expect(requireAdminScope()).resolves.toBeTruthy();
    });

    it("still denies someone who is not an admin", async () => {
      signedInAs({ memberships: [{ chapterId: BERLIN, roles: ["pilot"] }] }, 0);

      await denied(requireSuperAdmin);
      await denied(() => requireChapterAdmin(BERLIN));
    });
  });
});

describe("canReadFile", () => {
  const DE = "country-de";
  const HAMBURG = "chapter-hamburg";
  const MUENCHEN = "chapter-muenchen";
  const poolAdmins = {
    countryIds: [DE],
    chapters: [{ chapterId: HAMBURG, countryId: DE }],
  };
  const viewer = (id: string, over: Partial<Access> = {}) => ({
    user: { id },
    access: { role: null, countryAdminOf: [], memberships: [], ...over },
  });
  const adminOf = (chapterId: string) =>
    viewer("x", { memberships: [{ chapterId, roles: ["admin"] }] });

  it("shows a damage photo to its reporter and the pool's admins only", () => {
    const rule = {
      kind: "reporterOrAdmins",
      reporterId: "pilot-1",
      admins: poolAdmins,
    } as const;
    expect(canReadFile(viewer("pilot-1"), rule)).toBe(true);
    expect(canReadFile(viewer("x", { countryAdminOf: [DE] }), rule)).toBe(true);
    expect(canReadFile(adminOf(HAMBURG), rule)).toBe(true);
    expect(
      canReadFile(
        viewer("x", {
          memberships: [{ chapterId: HAMBURG, roles: ["pilot"] }],
        }),
        rule,
      ),
    ).toBe(false);
    expect(canReadFile(adminOf(MUENCHEN), rule)).toBe(false);
  });

  it("shows an entrance photo to the location's pilots but not its passengers", () => {
    const rule: FileReadRule = {
      kind: "members",
      chapterIds: [HAMBURG],
      roles: ["admin", "pilot"],
      admins: poolAdmins,
    };
    const member = (role: "pilot" | "passenger") =>
      viewer("x", { memberships: [{ chapterId: HAMBURG, roles: [role] }] });
    expect(canReadFile(member("pilot"), rule)).toBe(true);
    expect(canReadFile(member("passenger"), rule)).toBe(false);
    expect(canReadFile(viewer("x", { countryAdminOf: [DE] }), rule)).toBe(true);
  });

  it("keeps an unattached upload private to its uploader", () => {
    const rule = { kind: "uploader", userId: "pilot-1" } as const;
    expect(canReadFile(viewer("pilot-1"), rule)).toBe(true);
    expect(canReadFile(viewer("x"), rule)).toBe(false);
    expect(canReadFile(viewer("x"), { kind: "uploader", userId: null })).toBe(
      false,
    );
  });

  it("shows catalogue material to anyone signed in", () => {
    expect(canReadFile(viewer("x"), { kind: "anyone" })).toBe(true);
  });
});

describe("a superadmin changing who is superadmin", () => {
  const verifiedAt = profile.sessionPasskeyVerifiedAt as jest.Mock;
  const stillSuperadmin = admins.isSuperadmin as jest.Mock;

  beforeEach(() => {
    signedInAs({ role: "superadmin" });
    stillSuperadmin.mockResolvedValue(true);
  });

  it("is fresh right after signing in with a passkey", async () => {
    verifiedAt.mockResolvedValue(new Date(Date.now() - 60_000));
    await expect(requireSuperAdminStepUp()).resolves.toMatchObject({
      fresh: true,
    });
    expect(verifiedAt).toHaveBeenCalledWith("s1");
  });

  it("is stale five minutes after the passkey", async () => {
    verifiedAt.mockResolvedValue(new Date(Date.now() - 5 * 60_000 - 1));
    await expect(requireSuperAdminStepUp()).resolves.toMatchObject({
      fresh: false,
    });
  });

  it("is stale in a session no passkey opened", async () => {
    verifiedAt.mockResolvedValue(null);
    await expect(requireSuperAdminStepUp()).resolves.toMatchObject({
      fresh: false,
    });
  });

  it("counts as fresh in the translation sandbox, where nobody has a passkey", async () => {
    translatorMode.mockReturnValue(true);
    verifiedAt.mockResolvedValue(null);
    try {
      await expect(requireSuperAdminStepUp()).resolves.toMatchObject({
        fresh: true,
      });
    } finally {
      translatorMode.mockReturnValue(false);
    }
  });

  it("is denied once the role is gone from the database, whatever the cookie says", async () => {
    stillSuperadmin.mockResolvedValue(false);
    verifiedAt.mockResolvedValue(new Date());
    await denied(requireSuperAdminStepUp);
  });

  it("is denied to a country admin", async () => {
    signedInAs({ countryAdminOf: [DE] });
    verifiedAt.mockResolvedValue(new Date());
    await denied(requireSuperAdminStepUp);
    expect(stillSuperadmin).not.toHaveBeenCalled();
  });
});
