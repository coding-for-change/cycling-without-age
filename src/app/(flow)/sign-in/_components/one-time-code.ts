import { authClient } from "@/lib/auth-client";
import type { Channel } from "../../_components/flow-state";

type Identity = { channel: Channel; identifier: string };

/** `null` when the request succeeded, otherwise the HTTP status it failed with. */
export type CodeFailure = { status: number } | null;

const UNREACHABLE: CodeFailure = { status: 0 };

async function failureOf(
  request: Promise<{ error: { status: number } | null }>,
): Promise<CodeFailure> {
  const response = await request.catch(() => null);
  if (!response) return UNREACHABLE;
  return response.error && { status: response.error.status };
}

export function sendCode(
  { channel, identifier }: Identity,
  signal: AbortSignal,
): Promise<CodeFailure> {
  const fetchOptions = { signal };
  return failureOf(
    channel === "email"
      ? authClient.emailOtp.sendVerificationOtp({
          email: identifier,
          type: "sign-in",
          fetchOptions,
        })
      : authClient.phoneNumber.sendOtp({
          phoneNumber: identifier,
          fetchOptions,
        }),
  );
}

export function verifyCode(
  { channel, identifier }: Identity,
  code: string,
  signal: AbortSignal,
): Promise<CodeFailure> {
  const fetchOptions = { signal };
  return failureOf(
    channel === "email"
      ? authClient.signIn.emailOtp({
          email: identifier,
          otp: code,
          fetchOptions,
        })
      : authClient.phoneNumber.verify({
          phoneNumber: identifier,
          code,
          fetchOptions,
        }),
  );
}
