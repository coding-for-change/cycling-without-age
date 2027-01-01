import { answerStanding } from "./booking-answer";

const asked = {
  attendance: "booked" as const,
  answerRequested: true,
  answer: null,
};

describe("answerStanding", () => {
  it("waits for an answer until there is one", () => {
    expect(answerStanding(asked)).toBe("awaiting");
    expect(answerStanding({ ...asked, answer: "accepted" })).toBe("accepted");
  });

  it("says nothing about a seat nobody was asked about", () => {
    expect(answerStanding({ ...asked, answerRequested: false })).toBeNull();
  });

  it("says nothing about a seat that was given up", () => {
    expect(
      answerStanding({ ...asked, attendance: "cancelled", answer: "declined" }),
    ).toBeNull();
  });

  it("stops waiting once the ride is over, and keeps a yes", () => {
    expect(answerStanding(asked, true)).toBeNull();
    expect(answerStanding({ ...asked, answer: "accepted" }, true)).toBe(
      "accepted",
    );
  });
});
