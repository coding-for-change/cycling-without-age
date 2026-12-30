import { admins } from "@/features/admins";
import { chapters } from "@/features/chapters";
import { membership } from "@/features/membership";
import { chapterWithoutAdmin, countryWithoutAdmin } from "./admin-left";

jest.mock("@/features/admins", () => ({
  admins: { listSuperadminIds: jest.fn() },
}));
jest.mock("@/features/chapters", () => ({
  chapters: { getChapterCountryId: jest.fn(), listCountryAdmins: jest.fn() },
}));
jest.mock("@/features/membership", () => ({
  membership: { listChapterAdmins: jest.fn() },
}));
jest.mock("@/features/fleet", () => ({ fleet: {} }));
jest.mock("@/features/profile", () => ({ profile: {} }));

const chapterAdmins = membership.listChapterAdmins as jest.Mock;
const countryAdmins = chapters.listCountryAdmins as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  (admins.listSuperadminIds as jest.Mock).mockResolvedValue(["superadmin"]);
  (chapters.getChapterCountryId as jest.Mock).mockResolvedValue("country-de");
  chapterAdmins.mockResolvedValue([]);
  countryAdmins.mockResolvedValue([]);
});

describe("an admin leaving a chapter", () => {
  const event = {
    type: "chapter.adminLeft",
    chapterId: "chapter-berlin",
  } as const;

  it("reaches the country admins and superadmins when nobody is left", async () => {
    countryAdmins.mockResolvedValue([{ userId: "country-admin" }]);
    await expect(chapterWithoutAdmin.recipients(event)).resolves.toEqual([
      "country-admin",
      "superadmin",
    ]);
  });

  it("is no news while the chapter has another admin", async () => {
    chapterAdmins.mockResolvedValue([{ userId: "other-admin" }]);
    await expect(chapterWithoutAdmin.recipients(event)).resolves.toEqual([]);
  });
});

describe("an admin leaving a country", () => {
  const event = {
    type: "country.adminLeft",
    countryId: "country-de",
  } as const;

  it("reaches the superadmins when nobody is left", async () => {
    await expect(countryWithoutAdmin.recipients(event)).resolves.toEqual([
      "superadmin",
    ]);
  });

  it("is no news while the country has another admin", async () => {
    countryAdmins.mockResolvedValue([{ userId: "other-admin" }]);
    await expect(countryWithoutAdmin.recipients(event)).resolves.toEqual([]);
  });
});
