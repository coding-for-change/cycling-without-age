import type { Access } from "@/lib/access";
import { administersAny, chaptersOfGroup } from "@/use-cases/chat/group-scope";

jest.mock("@/features/chapters", () => ({
  chapters: {
    getChapterCountryId: jest.fn(async () => "country-dk"),
  },
}));

const FAABORG = "chapter-faaborg";
const access = (patch: Partial<Access> = {}): Access => ({
  role: null,
  countryAdminOf: [],
  memberships: [],
  ...patch,
});

describe("chaptersOfGroup", () => {
  it("is the group's one chapter today", () => {
    expect(chaptersOfGroup({ chapterId: FAABORG })).toEqual([FAABORG]);
    expect(chaptersOfGroup({ chapterId: null })).toEqual([]);
  });
});

describe("administersAny", () => {
  it("knows the chapter's admins, its country's admins and superadmins", async () => {
    await expect(
      administersAny(
        access({ memberships: [{ chapterId: FAABORG, roles: ["admin"] }] }),
        [FAABORG],
      ),
    ).resolves.toBe(true);
    await expect(
      administersAny(access({ countryAdminOf: ["country-dk"] }), [FAABORG]),
    ).resolves.toBe(true);
    await expect(
      administersAny(access({ role: "superadmin" }), [FAABORG]),
    ).resolves.toBe(true);
  });

  it("refuses a pilot and an admin of another chapter", async () => {
    await expect(
      administersAny(
        access({ memberships: [{ chapterId: FAABORG, roles: ["pilot"] }] }),
        [FAABORG],
      ),
    ).resolves.toBe(false);
    await expect(
      administersAny(
        access({
          memberships: [{ chapterId: "chapter-odense", roles: ["admin"] }],
          countryAdminOf: ["country-de"],
        }),
        [FAABORG],
      ),
    ).resolves.toBe(false);
  });
});
