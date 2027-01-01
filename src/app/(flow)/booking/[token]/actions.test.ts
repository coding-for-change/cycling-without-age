import { bookingAnswerToken } from "@/lib/crypto/booking-answer-signature";
import { DomainError } from "@/lib/domain-error";
import { withinRateLimit } from "@/lib/rate-limit";
import { answerBooking } from "@/use-cases/answer-booking";
import { answerBookingLinkAction } from "./actions";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/rate-limit", () => ({ withinRateLimit: jest.fn(() => true) }));
jest.mock("@/use-cases/answer-booking", () => ({
  answerBooking: jest.fn(async () => true),
}));

const LINK = { entryId: "entry-1", userId: "carer-1" };
const secret = process.env.BETTER_AUTH_SECRET;

beforeEach(() => {
  jest.clearAllMocks();
  process.env.BETTER_AUTH_SECRET = "test-secret";
});
afterAll(() => {
  process.env.BETTER_AUTH_SECRET = secret;
});

it("answers for whoever the link was signed for", async () => {
  await expect(
    answerBookingLinkAction({
      token: bookingAnswerToken(LINK),
      answer: "accepted",
      userId: "someone-else",
      entryId: "entry-2",
    }),
  ).resolves.toEqual({ ok: true, changed: true });
  expect(answerBooking).toHaveBeenCalledWith(LINK, "accepted");
});

it("turns a forged link away before it costs anything", async () => {
  const token = bookingAnswerToken(LINK);
  const forged =
    token.slice(0, 22) +
    bookingAnswerToken({ ...LINK, userId: "mallory" }).slice(22);
  await expect(
    answerBookingLinkAction({ token: forged, answer: "declined" }),
  ).resolves.toEqual({ ok: false, error: "unknownPassenger" });
  expect(withinRateLimit).not.toHaveBeenCalled();
  expect(answerBooking).not.toHaveBeenCalled();
});

it("refuses input of another shape", async () => {
  for (const input of [
    null,
    {},
    { token: bookingAnswerToken(LINK) },
    { token: bookingAnswerToken(LINK), answer: "maybe" },
    { token: "x".repeat(5_000), answer: "accepted" },
  ])
    await expect(answerBookingLinkAction(input)).resolves.toEqual({
      ok: false,
      error: "generic",
    });
  expect(answerBooking).not.toHaveBeenCalled();
});

it("slows down one link without a word about the seat", async () => {
  (withinRateLimit as jest.Mock).mockReturnValueOnce(false);
  await expect(
    answerBookingLinkAction({
      token: bookingAnswerToken(LINK),
      answer: "accepted",
    }),
  ).resolves.toEqual({ ok: false, error: "rateLimited" });
  expect(answerBooking).not.toHaveBeenCalled();
});

it("says why a seat cannot be taken back", async () => {
  (answerBooking as jest.Mock).mockRejectedValueOnce(
    new DomainError("rideFull"),
  );
  await expect(
    answerBookingLinkAction({
      token: bookingAnswerToken(LINK),
      answer: "accepted",
    }),
  ).resolves.toEqual({ ok: false, error: "rideFull" });
});
