"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { BookingAnswerName } from "@/features/rides/booking-answer";
import { haptics } from "@/lib/native/haptics";
import { StepError } from "../../../_components/step";
import { answerBookingLinkAction, type LinkAnswerResult } from "../actions";

type AnswerError = Extract<LinkAnswerResult, { ok: false }>["error"];

export function AnswerButtons({
  token,
  offers,
  errors,
}: {
  token: string;
  offers: { answer: BookingAnswerName; label: string }[];
  errors: Record<AnswerError, string>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const undoing = offers.length === 1;

  const send = (answer: BookingAnswerName) =>
    startTransition(async () => {
      setError(null);
      const result = await answerBookingLinkAction({ token, answer });
      if (result.ok) {
        haptics.success();
        return;
      }
      haptics.error();
      setError(errors[result.error]);
    });

  return (
    <div className="flex flex-col gap-3">
      {error ? <StepError>{error}</StepError> : null}
      {offers.map(({ answer, label }, index) => (
        <Button
          key={answer}
          disabled={pending}
          onClick={() => send(answer)}
          variant={index === 0 && !undoing ? "brand" : "outline"}
          size="hero"
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
