import type { DomainEvent } from "@/lib/events/catalog";
import { freezeCancelledEventChat } from "@/use-cases/ride-chat";
import { freezeRideChatListener } from "@/worker/listeners/freeze-ride-chat";

jest.mock("@/use-cases/ride-chat", () => ({
  freezeCancelledEventChat: jest.fn(),
}));

const freeze = freezeCancelledEventChat as jest.Mock;
const cancelled: DomainEvent = {
  type: "ride.cancelled",
  rideId: "ride-1",
  chapterId: "chapter-muenchen",
  actorUserId: "admin-1",
  reasonCode: "weather",
  pair: null,
  alreadyOver: false,
};

const run = () => freezeRideChatListener({ id: "event-1", event: cancelled });

beforeEach(() => jest.clearAllMocks());

describe("freezeRideChatListener", () => {
  it("hands a cancelled ride to the rule that freezes an event's chat", async () => {
    await run();
    expect(freeze).toHaveBeenCalledWith("ride-1");
  });

  it("lets a failed freeze fail the job", async () => {
    freeze.mockRejectedValue(new Error("db down"));
    await expect(run()).rejects.toThrow("db down");
  });
});
