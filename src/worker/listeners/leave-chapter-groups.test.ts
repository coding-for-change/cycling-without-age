import type { Envelope } from "@/lib/events/catalog";
import { leaveChapterGroups } from "@/use-cases/chat/leave-chapter-groups";
import { leaveChapterGroupsListener } from "./leave-chapter-groups";

jest.mock("@/use-cases/chat/leave-chapter-groups", () => ({
  leaveChapterGroups: jest.fn(),
}));

const leave = leaveChapterGroups as jest.Mock;

beforeEach(() => jest.clearAllMocks());

const roleChanged = (change: "promote" | "demote" | "remove") =>
  leaveChapterGroupsListener({
    id: "event-1",
    event: {
      type: "member.roleChanged",
      chapterId: "chapter-muenchen",
      userId: "user-piet",
      actorUserId: "user-admin",
      change,
      roles: [],
    },
  } as Envelope);

describe("leaveChapterGroupsListener", () => {
  it("takes someone removed from the chapter out of its groups", async () => {
    await roleChanged("remove");

    expect(leave).toHaveBeenCalledWith("user-piet", "chapter-muenchen");
  });

  it("leaves someone whose roles only changed in their groups", async () => {
    await roleChanged("demote");
    await roleChanged("promote");

    expect(leave).not.toHaveBeenCalled();
  });
});
