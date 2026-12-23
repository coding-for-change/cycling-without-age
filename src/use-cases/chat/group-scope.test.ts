import { admins } from "@/features/admins";
import { chapters } from "@/features/chapters";
import { membership } from "@/features/membership";
import type { Access } from "@/lib/access";
import {
  administersAny,
  chaptersOfGroup,
  mayRunGroups,
} from "@/use-cases/chat/group-scope";

jest.mock("@/features/admins", () => ({
  admins: { superadminsAmong: jest.fn(async () => new Set()) },
}));
jest.mock("@/features/chapters", () => ({
  chapters: {
    getChapterCountryId: jest.fn(async () => "country-dk"),
    listCountryAdmins: jest.fn(async () => []),
  },
}));
jest.mock("@/features/membership", () => ({
  membership: { getMembersRoles: jest.fn() },
}));

const getMembersRoles = membership.getMembersRoles as jest.Mock;
const listCountryAdmins = chapters.listCountryAdmins as jest.Mock;
const superadminsAmong = admins.superadminsAmong as jest.Mock;

const FAABORG = "chapter-faaborg";
const access = (patch: Partial<Access> = {}): Access => ({
  role: null,
  countryAdminOf: [],
  memberships: [],
  ...patch,
});

beforeEach(() => {
  jest.clearAllMocks();
  getMembersRoles.mockResolvedValue(
    new Map([
      ["user-pilot", ["pilot"]],
      ["user-admin", ["admin"]],
      ["user-passenger", ["passenger"]],
    ]),
  );
});

describe("chaptersOfGroup", () => {
  it("is the group's one chapter today", () => {
    expect(chaptersOfGroup({ chapterId: FAABORG })).toEqual([FAABORG]);
    expect(chaptersOfGroup({ chapterId: null })).toEqual([]);
  });
});

describe("mayRunGroups", () => {
  it("lets the chapter's pilots and admins run groups, never its passengers", async () => {
    await expect(
      mayRunGroups([FAABORG], ["user-pilot", "user-admin", "user-passenger"]),
    ).resolves.toEqual(new Set(["user-pilot", "user-admin"]));
  });

  it("lets the country admins above the chapter run groups", async () => {
    listCountryAdmins.mockResolvedValue([{ userId: "user-country" }]);

    await expect(mayRunGroups([FAABORG], ["user-country"])).resolves.toEqual(
      new Set(["user-country"]),
    );
  });

  it("lets superadmins run groups", async () => {
    superadminsAmong.mockImplementation(
      async (ids: string[]) => new Set(ids.filter((id) => id === "user-super")),
    );

    await expect(
      mayRunGroups([FAABORG], ["user-super", "user-stranger"]),
    ).resolves.toEqual(new Set(["user-super"]));
  });

  it("asks nothing for nobody", async () => {
    await expect(mayRunGroups([FAABORG], [])).resolves.toEqual(new Set());
    expect(getMembersRoles).not.toHaveBeenCalled();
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
