import type { Envelope } from "@/lib/events/catalog";
import { reviewGroupManagers } from "@/use-cases/chat/review-group-managers";
import {
  reviewGroupManagersListener,
  reviewsGroupManagers,
} from "./review-group-managers";

jest.mock("@/use-cases/chat/review-group-managers", () => ({
  reviewGroupManagers: jest.fn(),
}));

const review = reviewGroupManagers as jest.Mock;

beforeEach(() => jest.clearAllMocks());

const run = (event: Envelope["event"]) =>
  reviewGroupManagersListener({ id: "event-1", event });

describe("reviewGroupManagersListener", () => {
  it("listens to every event that changes what someone may do", () => {
    expect(reviewsGroupManagers("chapter.memberJoined")).toBe(true);
    expect(reviewsGroupManagers("member.invited")).toBe(true);
    expect(reviewsGroupManagers("member.roleChanged")).toBe(true);
    expect(reviewsGroupManagers("pilotApplication.decided")).toBe(true);
    expect(reviewsGroupManagers("countryAdmin.removed")).toBe(true);
    expect(reviewsGroupManagers("superadmin.removed")).toBe(true);
    expect(reviewsGroupManagers("ride.scheduled")).toBe(false);
  });

  it("checks the groups of someone whose chapter roles changed", async () => {
    await run({
      type: "member.roleChanged",
      chapterId: "chapter-faaborg",
      userId: "user-pia",
      actorUserId: "user-admin",
      change: "demote",
      roles: ["pilot"],
    });

    expect(review).toHaveBeenCalledWith("user-pia");
  });

  it("checks the groups of someone who lost the country admin role", async () => {
    await run({
      type: "countryAdmin.removed",
      countryId: "country-dk",
      userId: "user-pia",
      actorUserId: "user-super",
    });

    expect(review).toHaveBeenCalledWith("user-pia");
  });

  it("checks the groups of a former superadmin", async () => {
    await run({
      type: "superadmin.removed",
      userId: "user-pia",
      actorUserId: "user-super",
    });

    expect(review).toHaveBeenCalledWith("user-pia");
  });

  it("ignores events that change nobody's rights", async () => {
    await run({
      type: "ride.deleted",
      rideId: "ride-1",
      chapterId: "chapter-faaborg",
      actorUserId: null,
    } as Envelope["event"]);

    expect(review).not.toHaveBeenCalled();
  });
});
