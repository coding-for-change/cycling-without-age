import { followRoleGroups } from "@/use-cases/chat/follow-role-groups";
import { leaveChapterGroups } from "@/use-cases/chat/leave-chapter-groups";
import { reviewGroupManagers } from "@/use-cases/chat/review-group-managers";
import type { Envelope } from "@/lib/events/catalog";
import {
  followRoleGroupsListener,
  followsRoleGroups,
} from "./follow-role-groups";

jest.mock("@/use-cases/chat/follow-role-groups", () => ({
  followRoleGroups: jest.fn(),
}));
jest.mock("@/use-cases/chat/review-group-managers", () => ({
  reviewGroupManagers: jest.fn(),
}));
jest.mock("@/use-cases/chat/leave-chapter-groups", () => ({
  leaveChapterGroups: jest.fn(),
}));

const follow = followRoleGroups as jest.Mock;
const review = reviewGroupManagers as jest.Mock;
const leave = leaveChapterGroups as jest.Mock;

beforeEach(() => jest.clearAllMocks());

const run = (event: Envelope["event"]) =>
  followRoleGroupsListener({ id: "event-1", event });

describe("followRoleGroupsListener", () => {
  it("listens to every event that changes someone's roles in a chapter", () => {
    expect(followsRoleGroups("chapter.memberJoined")).toBe(true);
    expect(followsRoleGroups("member.invited")).toBe(true);
    expect(followsRoleGroups("member.roleChanged")).toBe(true);
    expect(followsRoleGroups("pilotApplication.decided")).toBe(true);
    expect(followsRoleGroups("ride.scheduled")).toBe(false);
  });

  it("follows a role change", async () => {
    await run({
      type: "member.roleChanged",
      chapterId: "chapter-faaborg",
      userId: "user-pia",
      actorUserId: "user-admin",
      change: "demote",
      roles: ["pilot"],
    });

    expect(follow).toHaveBeenCalledWith("user-pia", "chapter-faaborg");
  });

  it("follows an approved pilot application", async () => {
    await run({
      type: "pilotApplication.decided",
      applicationId: "application-1",
      chapterId: "chapter-faaborg",
      userId: "user-pia",
      actorUserId: "user-admin",
      approved: true,
      note: null,
    });

    expect(follow).toHaveBeenCalledWith("user-pia", "chapter-faaborg");
  });

  it("ignores a turned-down application", async () => {
    await run({
      type: "pilotApplication.decided",
      applicationId: "application-1",
      chapterId: "chapter-faaborg",
      userId: "user-pia",
      actorUserId: "user-admin",
      approved: false,
      note: null,
    });

    expect(follow).not.toHaveBeenCalled();
    expect(review).not.toHaveBeenCalled();
  });

  it("lets a manager who lost the right step down before the role sync", async () => {
    const order: string[] = [];
    review.mockImplementation(async () => order.push("review"));
    follow.mockImplementation(async () => order.push("follow"));

    await run({
      type: "member.roleChanged",
      chapterId: "chapter-faaborg",
      userId: "user-pia",
      actorUserId: "user-admin",
      change: "demote",
      roles: ["passenger"],
    });

    expect(review).toHaveBeenCalledWith("user-pia");
    expect(order).toEqual(["review", "follow"]);
  });

  it("takes someone removed from the chapter out of its groups, then steps them down and syncs", async () => {
    const order: string[] = [];
    leave.mockImplementation(async () => order.push("leave"));
    review.mockImplementation(async () => order.push("review"));
    follow.mockImplementation(async () => order.push("follow"));

    await run({
      type: "member.roleChanged",
      chapterId: "chapter-faaborg",
      userId: "user-pia",
      actorUserId: "user-admin",
      change: "remove",
      roles: [],
    });

    expect(leave).toHaveBeenCalledWith("user-pia", "chapter-faaborg");
    expect(order).toEqual(["leave", "review", "follow"]);
  });

  it("leaves the groups alone when roles only change", async () => {
    await run({
      type: "member.roleChanged",
      chapterId: "chapter-faaborg",
      userId: "user-pia",
      actorUserId: "user-admin",
      change: "demote",
      roles: ["passenger"],
    });

    expect(leave).not.toHaveBeenCalled();
  });
});
