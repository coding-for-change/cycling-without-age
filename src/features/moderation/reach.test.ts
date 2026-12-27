import { resolveAdminScope, type Access } from "@/lib/access";
import { reviewReachOf } from "./reach";

const COUNTRIES = [
  { id: "de", code: "DE", name: "Germany" },
  { id: "dk", code: "DK", name: "Denmark" },
];
const chapter = (id: string, countryId: string) => ({
  id,
  slug: id,
  name: id,
  countryId,
});
const CHAPTERS = [
  chapter("berlin", "de"),
  chapter("munich", "de"),
  chapter("aarhus", "dk"),
];

const reachOf = (access: Partial<Access>) =>
  reviewReachOf(
    "reviewer",
    resolveAdminScope(
      { role: null, countryAdminOf: [], memberships: [], ...access },
      COUNTRIES,
      CHAPTERS,
    ),
  );

describe("reviewReachOf", () => {
  it("gives a chapter admin their chapter, without reports about admins", () => {
    expect(
      reachOf({ memberships: [{ chapterId: "berlin", roles: ["admin"] }] }),
    ).toEqual({
      reviewerId: "reviewer",
      everywhere: false,
      chapterIds: ["berlin"],
      countryChapterIds: [],
    });
  });

  it("adds reports about admins only where someone is a country admin", () => {
    expect(
      reachOf({
        countryAdminOf: ["dk"],
        memberships: [{ chapterId: "berlin", roles: ["admin"] }],
      }),
    ).toMatchObject({
      everywhere: false,
      chapterIds: ["berlin", "aarhus"],
      countryChapterIds: ["aarhus"],
    });
  });

  it("lets a superadmin see everything", () => {
    expect(reachOf({ role: "superadmin" }).everywhere).toBe(true);
  });
});
