import { membership } from "@/features/membership";
import { passengers } from "@/features/passengers";
import { changeMemberRole } from "./change-member-role";

jest.mock("@/features/membership", () => ({
  membership: { changeMemberRole: jest.fn() },
}));
jest.mock("@/features/passengers", () => ({
  passengers: {
    listPassengersManagedBy: jest.fn(),
    othersOf: (riders: { userId: string | null }[]) =>
      riders.filter((rider) => rider.userId === null),
  },
}));

const managed = passengers.listPassengersManagedBy as jest.Mock;
const change = membership.changeMemberRole as jest.Mock;

const CHAPTER = "chapter-muenchen";
const input = (kind: "promote" | "demote" | "remove") => ({
  userId: "admin-anna",
  chapterId: CHAPTER,
  actorUserId: "admin-ben",
  change: kind,
});

beforeEach(() => {
  jest.clearAllMocks();
  managed.mockResolvedValue([]);
});

describe("changeMemberRole", () => {
  it.each(["demote", "remove"] as const)(
    "refuses to %s someone who still looks after riders here without an account",
    async (kind) => {
      managed.mockResolvedValue([{ chapterId: CHAPTER, userId: null }]);

      await expect(changeMemberRole(input(kind))).rejects.toMatchObject({
        code: "managesRiders",
      });
      expect(change).not.toHaveBeenCalled();
    },
  );

  it("lets them go when their riders ride with another chapter or have their own account", async () => {
    managed.mockResolvedValue([
      { chapterId: "chapter-hamburg", userId: null },
      { chapterId: CHAPTER, userId: "user-inge" },
    ]);

    await changeMemberRole(input("remove"));

    expect(change).toHaveBeenCalledWith(input("remove"));
  });

  it("promotes without looking at riders", async () => {
    await changeMemberRole(input("promote"));

    expect(managed).not.toHaveBeenCalled();
    expect(change).toHaveBeenCalledWith(input("promote"));
  });
});
