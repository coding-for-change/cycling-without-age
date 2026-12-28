"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { BOOKING_ANSWERS } from "@/features/rides";
import { verifyBookingAnswerToken } from "@/lib/crypto/booking-answer-signature";
import { createAttempt, type ActionResult } from "@/lib/domain-error";
import { withinRateLimit } from "@/lib/rate-limit";
import { answerBooking } from "@/use-cases/answer-booking";

const { attempt } = createAttempt(
  [
    "pleasureLimit",
    "rideClosed",
    "rideFull",
    "riderBooked",
    "unknownPassenger",
    "unknownRide",
  ],
  () => {
    revalidatePath("/booking/[token]", "page");
    revalidatePath("/passenger", "layout");
    revalidatePath("/pilot", "layout");
    revalidatePath("/admin", "layout");
  },
);

/** Every no writes to the chapter, so a link may change its mind only so often. */
const HOUR_LIMIT = { max: 6, windowMs: 60 * 60_000 };
const DAY_LIMIT = { max: 12, windowMs: 24 * 60 * 60_000 };

const answerInput = z.object({
  token: z.string().max(400),
  answer: z.enum(BOOKING_ANSWERS),
});

export type LinkAnswerResult = ActionResult<
  | "pleasureLimit"
  | "rideClosed"
  | "rideFull"
  | "riderBooked"
  | "unknownPassenger"
  | "unknownRide"
  | "rateLimited"
  | "generic",
  { changed: boolean }
>;

/**
 * The one action nobody signs in for: the signed link says which seat and which
 * account, and the use case checks that this account still speaks for the rider.
 * A forged link is turned away before the limiter, which would otherwise keep a
 * window for every token anyone makes up.
 */
export async function answerBookingLinkAction(
  input: unknown,
): Promise<LinkAnswerResult> {
  const parsed = answerInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic" };
  const link = verifyBookingAnswerToken(parsed.data.token);
  if (!link) return { ok: false, error: "unknownPassenger" };
  const seat = `${link.entryId}:${link.userId}`;
  if (
    !withinRateLimit(`booking-answer:${seat}`, HOUR_LIMIT) ||
    !withinRateLimit(`booking-answer-day:${seat}`, DAY_LIMIT)
  )
    return { ok: false, error: "rateLimited" };
  return attempt(async () => ({
    changed: await answerBooking(link, parsed.data.answer),
  }));
}
