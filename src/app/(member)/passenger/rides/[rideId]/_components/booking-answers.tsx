"use client";

import { useTransition } from "react";
import { notify, type NotifyLabels } from "@/components/action-feedback";
import { Button } from "@/components/ui/button";
import type { BookingAnswerName } from "@/features/rides/booking-answer";
import { answerBookingAction } from "../../actions";

export type BookingQuestion = {
  entryId: string;
  title: string;
  body: string;
  offers: { answer: BookingAnswerName; label: string; done: string }[];
};

/** A seat the chapter booked, with the answer it asks for, one card per rider. */
export function BookingAnswers({
  questions,
  errors,
}: {
  questions: BookingQuestion[];
  errors: NotifyLabels["errors"];
}) {
  return questions.map((question) => (
    <BookingAnswerCard
      key={question.entryId}
      question={question}
      errors={errors}
    />
  ));
}

function BookingAnswerCard({
  question: { entryId, title, body, offers },
  errors,
}: {
  question: BookingQuestion;
  errors: NotifyLabels["errors"];
}) {
  const [pending, startTransition] = useTransition();

  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-mint-tint p-4">
      <div className="flex flex-col gap-1.25">
        <h2 className="text-base">{title}</h2>
        <p className="text-sm text-ink-soft">{body}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        {offers.map(({ answer, label, done }, index) => (
          <Button
            key={answer}
            type="button"
            disabled={pending}
            variant={index === 0 ? "brand" : "outline"}
            className="min-h-12 flex-1 rounded-full"
            onClick={() =>
              startTransition(async () => {
                notify(await answerBookingAction({ entryId, answer }), {
                  done,
                  errors,
                });
              })
            }
          >
            {label}
          </Button>
        ))}
      </div>
    </section>
  );
}
