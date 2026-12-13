"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useCharacter } from "@/components/character";
import { haptics } from "@/lib/native/haptics";
import { formatMessage } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locales";
import { Button } from "@/components/ui/button";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Step } from "../../_components/step";
import { useAttempts } from "../../_components/use-attempts";
import { useFlow } from "../../_components/flow-state";
import { finishSignIn } from "./finish-sign-in";
import { sendCode, verifyCode } from "./one-time-code";

const RESEND_AFTER_MS = 30_000;
const CODE_LENGTH = 6;
const SLOTS = Array.from({ length: CODE_LENGTH }, (_, index) => index);

type Strings = {
  title: string;
  sentToEmail: string;
  sentToPhone: string;
  label: string;
  resend: string;
  resendWait: string;
  resent: string;
  change: string;
  errors: Record<string, string>;
};

export function CodeStep({
  strings,
  locale,
}: {
  strings: Strings;
  locale: Locale;
}) {
  const router = useRouter();
  const { flow, restored, update } = useFlow();
  const beginAttempt = useAttempts();
  const { say, oops } = useCharacter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [canResend, setCanResend] = useState(false);
  const [pending, startTransition] = useTransition();
  const codeInput = useRef<HTMLInputElement>(null);

  const { channel, identifier, display } = flow;

  useEffect(() => {
    if (restored && !identifier) router.replace("/sign-in");
  }, [restored, identifier, router]);

  useEffect(() => {
    const timer = setTimeout(() => setCanResend(true), RESEND_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (error && !pending) codeInput.current?.focus();
  }, [error, pending]);

  if (!identifier || !channel) return <Step title={strings.title} />;

  const failWith = (key: string) => {
    haptics.error();
    oops();
    say("triste");
    setError(strings.errors[key] ?? strings.errors.generic);
    setCode("");
  };

  const verify = (value: string) => {
    setError(null);
    const signal = beginAttempt();
    startTransition(async () => {
      const failure = await verifyCode({ channel, identifier }, value, signal);
      if (signal.aborted) return;

      if (failure) {
        return failWith(
          failure.status === 429
            ? "rateLimited"
            : failure.status === 400
              ? "invalid"
              : "generic",
        );
      }

      haptics.success();
      say("heureux", 4000);
      update({ role: null });
      await finishSignIn();
    });
  };

  const resend = () => {
    setCanResend(false);
    setError(null);
    const signal = beginAttempt();
    startTransition(async () => {
      const failure = await sendCode({ channel, identifier }, signal);
      // Scheduled before any return: a failed or abandoned send must not leave
      // the button disabled for the rest of the page's life.
      setTimeout(() => setCanResend(true), RESEND_AFTER_MS);
      if (signal.aborted) return;
      if (failure) return failWith("generic");
      setNotice(strings.resent);
    });
  };

  return (
    <Step
      title={strings.title}
      description={formatMessage(
        channel === "email" ? strings.sentToEmail : strings.sentToPhone,
        { identifier: display ?? identifier },
        locale,
      )}
      action={
        <div className="space-y-3 text-center">
          <Button
            variant="ghost"
            disabled={!canResend || pending}
            onClick={resend}
            className="h-12 w-full rounded-full text-base"
          >
            {canResend ? strings.resend : strings.resendWait}
          </Button>
          <Button
            variant="link"
            onClick={() => router.replace("/sign-in")}
            className="h-11 w-full text-base text-ink-soft"
          >
            {strings.change}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col items-center">
        <label
          htmlFor="code"
          className="sr-only"
        >
          {strings.label}
        </label>
        <InputOTP
          ref={codeInput}
          id="code"
          maxLength={CODE_LENGTH}
          value={code}
          disabled={pending}
          onChange={(next) => {
            setError(null);
            setCode(next);
            if (next.length < CODE_LENGTH) return;
            codeInput.current?.blur();
            verify(next);
          }}
          autoFocus
          // Explicit although input-otp already defaults to both: SMS
          // auto-fill on iOS and Android is an acceptance criterion, not an
          // implementation detail to inherit silently.
          autoComplete="one-time-code"
          inputMode="numeric"
          containerClassName="gap-2"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "code-error" : undefined}
        >
          <InputOTPGroup className="gap-2">
            {SLOTS.map((index) => (
              <InputOTPSlot
                key={index}
                index={index}
                className="size-13 rounded-xl border border-line text-2xl font-bold first:rounded-l-xl last:rounded-r-xl data-[active=true]:border-ink data-[active=true]:ring-0"
              />
            ))}
          </InputOTPGroup>
        </InputOTP>

        {error && (
          <p
            id="code-error"
            role="alert"
            className="mt-4 text-sm text-red-ink"
          >
            {error}
          </p>
        )}
        {!error && notice && (
          <p
            role="status"
            className="mt-4 text-sm text-ink-soft"
          >
            {notice}
          </p>
        )}
      </div>
    </Step>
  );
}
