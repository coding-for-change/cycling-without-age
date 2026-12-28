import {
  bookingAnswerToken,
  verifyBookingAnswerToken,
} from "./booking-answer-signature";
import { feedToken, newFeedKey } from "./feed-signature";

const ORIGINAL = process.env.BETTER_AUTH_SECRET;
const LINK = { entryId: "cm1entry", userId: "user-inge" };

beforeEach(() => {
  process.env.BETTER_AUTH_SECRET = "test-secret-one";
});

afterAll(() => {
  process.env.BETTER_AUTH_SECRET = ORIGINAL;
});

describe("booking answer links", () => {
  it("reads back the seat and the recipient it was signed for", () => {
    expect(verifyBookingAnswerToken(bookingAnswerToken(LINK))).toEqual(LINK);
  });

  it("fits a path segment that a mail program links whole", () => {
    expect(bookingAnswerToken(LINK)).toMatch(/^[A-Za-z0-9_-]+[A-Za-z0-9]$/);
  });

  it("rejects another seat or another recipient under the same signature", () => {
    const signature = bookingAnswerToken(LINK).slice(0, 22);
    for (const forged of [
      { ...LINK, entryId: "cm1other" },
      { ...LINK, userId: "user-mallory" },
    ])
      expect(
        verifyBookingAnswerToken(
          `${signature}${bookingAnswerToken(forged).slice(22)}`,
        ),
      ).toBeNull();
  });

  it("rejects a change to any character", () => {
    const token = bookingAnswerToken(LINK);
    for (let at = 0; at < token.length; at += 1) {
      const swapped = token[at] === "A" ? "B" : "A";
      expect(
        verifyBookingAnswerToken(
          token.slice(0, at) + swapped + token.slice(at + 1),
        ),
      ).toBeNull();
    }
  });

  it("rejects malformed input", () => {
    for (const bad of [
      "",
      "x",
      "a".repeat(22),
      `${bookingAnswerToken(LINK)}.`,
      `../${bookingAnswerToken(LINK)}`,
      "a".repeat(1_000),
    ])
      expect(verifyBookingAnswerToken(bad)).toBeNull();
  });

  it("shares no key with calendar feeds", () => {
    const [, signature] = feedToken(newFeedKey()).split(".");
    expect(
      verifyBookingAnswerToken(
        `${signature}${bookingAnswerToken(LINK).slice(22)}`,
      ),
    ).toBeNull();
  });

  it("stops verifying once the server secret changes", () => {
    const token = bookingAnswerToken(LINK);
    process.env.BETTER_AUTH_SECRET = "test-secret-two";
    expect(verifyBookingAnswerToken(token)).toBeNull();
  });

  it("refuses to sign without a secret", () => {
    delete process.env.BETTER_AUTH_SECRET;
    expect(() => bookingAnswerToken(LINK)).toThrow(/BETTER_AUTH_SECRET/);
  });
});
