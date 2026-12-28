import { createHash } from "node:crypto";

export type IdTokenCheck<Context = unknown> = (
  token: string,
  nonce?: string,
  context?: Context,
) => Promise<boolean>;

const sha256Hex = (value: string) =>
  createHash("sha256").update(value).digest("hex");

/**
 * better-auth on its own also lets an ID token through with no nonce, or
 * with the token's own nonce claim sent back, so a leaked token could sign in
 * again. The apps hand Apple or Google the SHA-256 of a random nonce and send
 * this server the raw nonce, which only the device and this server ever see:
 * only that pair passes.
 */
export const requireRawNonce =
  <Context>(check: IdTokenCheck<Context>): IdTokenCheck<Context> =>
  async (token, nonce, context) =>
    nonce ? check(token, sha256Hex(nonce), context) : false;
