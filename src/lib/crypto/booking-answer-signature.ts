import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

/**
 * The Accept and Decline links in a booking mail work without signing in, so
 * the link itself says which seat it answers for and who it was sent to. Both
 * are signed under a subkey of `BETTER_AUTH_SECRET` and stored nowhere. A valid
 * signature only proves the link is ours: whether it may still answer is asked
 * again every time it is used (`use-cases/answer-booking`).
 */

const SIGNATURE_BYTES = 16;
const SUBKEY_INFO = "cwa.booking-answer.v1";
const TOKEN = /^([A-Za-z0-9_-]{22})([A-Za-z0-9_-]{4,300})$/;
const SEPARATOR = ":";

export type BookingLink = { entryId: string; userId: string };

let cachedSecret: string | null = null;
let cachedSubkey: Buffer | null = null;

const subkey = (): Buffer => {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret)
    throw new Error(
      "BETTER_AUTH_SECRET is missing — booking answer links cannot be signed",
    );
  if (secret === cachedSecret && cachedSubkey) return cachedSubkey;

  cachedSubkey = Buffer.from(hkdfSync("sha256", secret, "", SUBKEY_INFO, 32));
  cachedSecret = secret;
  return cachedSubkey;
};

const signatureOf = (body: string) =>
  createHmac("sha256", subkey())
    .update(body)
    .digest()
    .subarray(0, SIGNATURE_BYTES)
    .toString("base64url");

export function bookingAnswerToken({ entryId, userId }: BookingLink): string {
  if (entryId.includes(SEPARATOR))
    throw new Error("A roster entry id cannot hold the separator");
  const body = Buffer.from(`${entryId}${SEPARATOR}${userId}`).toString(
    "base64url",
  );
  return `${signatureOf(body)}${body}`;
}

/** What a token was signed for, or `null` — never a reason. */
export function verifyBookingAnswerToken(token: string): BookingLink | null {
  const match = TOKEN.exec(token);
  if (!match) return null;
  const [, signature, body] = match;
  const expected = Buffer.from(signatureOf(body));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return null;
  const [entryId, ...rest] = Buffer.from(body, "base64url")
    .toString()
    .split(SEPARATOR);
  const userId = rest.join(SEPARATOR);
  return entryId && userId ? { entryId, userId } : null;
}
