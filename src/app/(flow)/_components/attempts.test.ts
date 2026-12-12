import { createAttempts } from "./attempts";

it("hands out a live signal", () => {
  expect(createAttempts().begin().aborted).toBe(false);
});

it("cancels the running attempt", () => {
  const attempts = createAttempts();
  const signal = attempts.begin();

  attempts.cancel();

  expect(signal.aborted).toBe(true);
});

it("invalidates the previous attempt when a new one begins", () => {
  const attempts = createAttempts();
  const first = attempts.begin();
  const second = attempts.begin();

  expect(first.aborted).toBe(true);
  expect(second.aborted).toBe(false);
});

it("can cancel with nothing running", () => {
  expect(() => createAttempts().cancel()).not.toThrow();
});
