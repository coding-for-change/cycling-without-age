import { admins } from "@/features/admins";
import { chapters } from "@/features/chapters";
import { membership } from "@/features/membership";
import { profile } from "@/features/profile";
import type { Access } from "@/lib/access";
import { adminDeparture } from "./admin-departure";

jest.mock("@/features/admins", () => ({
  admins: { isLastSuperadmin: jest.fn() },
}));
jest.mock("@/features/chapters", () => ({
  chapters: {
    getChapters: jest.fn(),
    getCountry: jest.fn(),
    listCountryAdmins: jest.fn(),
  },
}));
jest.mock("@/features/membership", () => ({
  membership: { listMembersOfChapters: jest.fn() },
}));
jest.mock("@/features/profile", () => ({
  profile: { countPasskeys: jest.fn() },
}));

const TOM = "admin-tom";
const PILOT: Access = {
  role: "user",
  countryAdminOf: [],
  memberships: [{ chapterId: "berlin", roles: ["pilot"] }],
};
const BERLIN_ADMIN: Access = {
  ...PILOT,
  memberships: [{ chapterId: "berlin", roles: ["admin"] }],
};

const member = (userId: string, role: string) => ({
  userId,
  organizationId: "berlin",
  role,
});

const members = (...rows: ReturnType<typeof member>[]) =>
  (membership.listMembersOfChapters as jest.Mock).mockResolvedValue([
    member(TOM, "admin"),
    ...rows,
  ]);

beforeEach(() => {
  jest.clearAllMocks();
  (chapters.getChapters as jest.Mock).mockResolvedValue([
    { id: "berlin", name: "Berlin" },
  ]);
  (chapters.getCountry as jest.Mock).mockResolvedValue({ name: "Germany" });
  (profile.countPasskeys as jest.Mock).mockResolvedValue(1);
  members();
});

describe("adminDeparture", () => {
  it("asks the database nothing for someone who is no admin", async () => {
    await expect(adminDeparture("pilot-anna", PILOT)).resolves.toEqual({
      isSuperadmin: false,
      isLastSuperadmin: false,
      administers: [],
      chaptersWithoutAdmin: [],
      countriesWithoutAdmin: [],
      chaptersToHandOver: [],
    });
    expect(admins.isLastSuperadmin).not.toHaveBeenCalled();
    expect(membership.listMembersOfChapters).not.toHaveBeenCalled();
  });

  it("needs no successor while another admin stays", async () => {
    members(member("eva", "pilot,admin"));
    await expect(adminDeparture(TOM, BERLIN_ADMIN)).resolves.toMatchObject({
      administers: ["Berlin"],
      chaptersWithoutAdmin: [],
      chaptersToHandOver: [],
    });
  });

  it("lets the only admin hand the chapter to another member", async () => {
    members(member("pilot-anna", "pilot"));
    await expect(adminDeparture(TOM, BERLIN_ADMIN)).resolves.toMatchObject({
      chaptersWithoutAdmin: [],
      chaptersToHandOver: [{ chapterId: "berlin", chapterName: "Berlin" }],
    });
  });

  it("names a chapter where nobody could take over", async () => {
    await expect(adminDeparture(TOM, BERLIN_ADMIN)).resolves.toMatchObject({
      chaptersWithoutAdmin: ["Berlin"],
      chaptersToHandOver: [],
    });
  });

  it("offers no handover to an admin without a passkey, who could not appoint anyone", async () => {
    (profile.countPasskeys as jest.Mock).mockResolvedValue(0);
    members(member("pilot-anna", "pilot"));
    await expect(adminDeparture(TOM, BERLIN_ADMIN)).resolves.toMatchObject({
      chaptersWithoutAdmin: ["Berlin"],
      chaptersToHandOver: [],
    });
  });

  it("names a country only when its last admin leaves", async () => {
    const access = { ...PILOT, countryAdminOf: ["de"] };
    const listed = chapters.listCountryAdmins as jest.Mock;

    listed.mockResolvedValue([{ userId: TOM }]);
    await expect(adminDeparture(TOM, access)).resolves.toMatchObject({
      administers: ["Germany"],
      countriesWithoutAdmin: ["Germany"],
    });

    listed.mockResolvedValue([{ userId: TOM }, { userId: "eva" }]);
    await expect(adminDeparture(TOM, access)).resolves.toMatchObject({
      administers: ["Germany"],
      countriesWithoutAdmin: [],
    });
  });

  it.each([true, false])(
    "says whether a superadmin is the last one (%s)",
    async (isLastSuperadmin) => {
      (admins.isLastSuperadmin as jest.Mock).mockResolvedValue(
        isLastSuperadmin,
      );
      await expect(
        adminDeparture(TOM, { ...PILOT, role: "superadmin" }),
      ).resolves.toMatchObject({ isSuperadmin: true, isLastSuperadmin });
    },
  );
});
