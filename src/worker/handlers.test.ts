import { eventTypes } from "@/lib/events/catalog";
import { handlers } from "./handlers";

jest.mock("@/features/chapters", () => ({ chapters: {} }));
jest.mock("@/features/membership", () => ({ membership: {} }));
jest.mock("@/features/profile", () => ({ profile: {} }));
jest.mock("@/features/passengers", () => ({ passengers: {} }));

const listenersOf = (type: (typeof eventTypes)[number]) =>
  Object.keys(handlers[type]).sort();

describe("handlers", () => {
  it("has an entry for every event, even one nobody listens to", () => {
    expect(Object.keys(handlers).sort()).toEqual([...eventTypes].sort());
  });

  it("tells the people a reminder or an empty roster concerns", () => {
    for (const type of [
      "ride.riderReminderDue",
      "ride.volunteerReminderDue",
      "ride.noDemand",
      "ride.rosterRefilled",
    ] as const)
      expect(listenersOf(type)).toEqual(["notify"]);
  });

  it("keeps the ride's chat in step when a seat is given up or taken back", () => {
    expect(listenersOf("ride.riderRemoved")).toEqual([
      "notify",
      "syncRideChat",
    ]);
    expect(listenersOf("ride.riderBooked")).toEqual(["notify", "syncRideChat"]);
  });

  it("opens an event's chat as soon as it is scheduled or announced", () => {
    expect(listenersOf("ride.scheduled")).toEqual([
      "linkRideRequest",
      "syncRideChat",
    ]);
    expect(listenersOf("ride.announced")).toEqual(
      expect.arrayContaining(["syncRideChat"]),
    );
  });

  it("closes an event's chat when it is cancelled", () => {
    expect(listenersOf("ride.cancelled")).toEqual(
      expect.arrayContaining(["freezeRideChat"]),
    );
  });

  it("lets events queued by the former roster closing pass without a job", () => {
    expect(listenersOf("ride.completed")).toEqual([]);
    expect(listenersOf("ride.reopened")).toEqual([]);
  });
});
