export type SignInOutcome = "signedIn" | "redirecting" | "canceled" | "failed";

const toHex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

/**
 * A fresh nonce for signing in with an ID token: the provider signs `hashed`,
 * better-auth gets `raw` (`requireRawNonce` in `src/lib/id-token-nonce.ts`).
 */
export async function createNonce() {
  const raw = crypto.randomUUID();
  const hashed = toHex(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw)),
  );
  return { raw, hashed };
}

/** A native sign-in sheet rejects with the code `CANCELED` when it is dismissed. */
export const failedOrCanceled = (error: unknown): SignInOutcome =>
  (error as { code?: string } | null)?.code === "CANCELED"
    ? "canceled"
    : "failed";
