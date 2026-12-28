import { isEditable, isOver, shownStatus } from "./ride-status";

const NOW = new Date("2026-09-08T10:00:00Z");
const ride = (status: string, endsAt: string) => ({
  status: status as "scheduled",
  endsAt: new Date(endsAt),
});

describe("a ride's status", () => {
  it("counts as completed once it ended, without anyone closing it", () => {
    const past = ride("scheduled", "2026-09-08T09:59:59Z");
    expect(isOver(past, NOW)).toBe(true);
    expect(shownStatus(past, NOW)).toBe("completed");
  });

  it("is still going until its end", () => {
    const running = ride("scheduled", "2026-09-08T10:00:00Z");
    expect(isOver(running, NOW)).toBe(false);
    expect(shownStatus(running, NOW)).toBe("scheduled");
  });

  it("never completes when it was cancelled", () => {
    const cancelled = ride("cancelled", "2026-09-07T10:00:00Z");
    expect(isOver(cancelled, NOW)).toBe(false);
    expect(shownStatus(cancelled, NOW)).toBe("cancelled");
  });

  it("can be changed unless cancelled or closed by hand in the past", () => {
    expect(isEditable({ status: "scheduled", completedAt: null })).toBe(true);
    expect(isEditable({ status: "scheduled", completedAt: NOW })).toBe(false);
    expect(isEditable({ status: "cancelled", completedAt: null })).toBe(false);
  });
});
