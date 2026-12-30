import { membership } from "@/features/membership";
import { requireChapterAdmin } from "@/lib/auth-guards";
import { searchSuccessorsAction } from "./actions";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/cache-tags", () => ({ invalidateAccess: jest.fn() }));
jest.mock("@/lib/auth-guards", () => ({
  requireAuth: jest.fn(),
  requireChapterAdmin: jest.fn(),
}));
jest.mock("@/lib/avatar", () => ({
  avatarSeed: (email: string) => email,
  avatarSvg: (seed: string) => `<svg ${seed}>`,
}));
jest.mock("@/features/membership", () => ({
  MAX_PILOT_CHAPTERS: 3,
  membership: { searchMembersByName: jest.fn() },
}));

const guard = requireChapterAdmin as jest.Mock;
const search = membership.searchMembersByName as jest.Mock;

const found = (userId: string, name: string) => ({
  userId,
  name,
  email: `${userId}@example.com`,
  contact: `${userId}@example.com`,
  chapterId: "berlin",
});

beforeEach(() => {
  jest.clearAllMocks();
  guard.mockResolvedValue({ user: { id: "admin-tom" } });
});

describe("searchSuccessorsAction", () => {
  it("finds members of the chapter, never the admin who is leaving", async () => {
    search.mockResolvedValue([found("anna", "Anna")]);

    await expect(
      searchSuccessorsAction({ chapterId: "berlin", query: " an " }),
    ).resolves.toEqual({
      ok: true,
      people: [
        {
          userId: "anna",
          name: "Anna",
          avatarSvg: "<svg anna@example.com>",
          subtitle: null,
        },
      ],
    });
    expect(guard).toHaveBeenCalledWith("berlin");
    expect(search).toHaveBeenCalledWith(["berlin"], "an", {
      limit: 6,
      excludeUserId: "admin-tom",
    });
  });

  it("tells two people with the same name apart by their contact", async () => {
    search.mockResolvedValue([found("1", "Anna"), found("2", "Anna")]);

    await expect(
      searchSuccessorsAction({ chapterId: "berlin", query: "an" }),
    ).resolves.toMatchObject({
      people: [{ subtitle: "1@example.com" }, { subtitle: "2@example.com" }],
    });
  });

  it("finds nobody for someone who does not run the chapter", async () => {
    guard.mockRejectedValue(new Error("forbidden"));

    await expect(
      searchSuccessorsAction({ chapterId: "berlin", query: "an" }),
    ).rejects.toThrow("forbidden");
    expect(search).not.toHaveBeenCalled();
  });
});
