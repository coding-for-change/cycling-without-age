import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { BOOKING_ANSWERS, type BookingAnswerName } from "@/features/rides";
import { calendarDate } from "@/lib/calendar";
import { verifyBookingAnswerToken } from "@/lib/crypto/booking-answer-signature";
import {
  formatLongDateWithWeekday,
  formatTimeRange,
  resolveLocale,
} from "@/lib/format";
import { getDictionary, getLocale } from "@/lib/i18n";
import { formatMessage } from "@/lib/i18n/format";
import { withinRateLimit } from "@/lib/rate-limit";
import {
  bookingAnswerView,
  type BookingAnswerView,
} from "@/use-cases/answer-booking";
import { Step, StepSkeleton } from "../../_components/step";
import { StepTransition } from "../../_components/step-transition";
import { AnswerButtons } from "./_components/answer-buttons";

export const metadata: Metadata = {
  title: "Cycling Without Age",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const VIEW_LIMIT = { max: 60, windowMs: 10 * 60_000 };

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ answer?: string | string[] }>;
};

export default function BookingAnswerPage(props: Props) {
  return (
    <StepTransition>
      <Suspense fallback={<StepSkeleton />}>
        <BookingAnswer {...props} />
      </Suspense>
    </StepTransition>
  );
}

/**
 * Opening the link changes nothing, so a mail program that follows links on its
 * own answers for nobody. It shows a first name and where and when to be, never
 * who else rides.
 */
async function BookingAnswer({ params, searchParams }: Props) {
  await connection();
  const [{ token }, { answer }, dict, language, head] = await Promise.all([
    params,
    searchParams,
    getDictionary(),
    getLocale(),
    headers(),
  ]);
  const strings = dict.passenger.rides.answer;
  const link = verifyBookingAnswerToken(token);
  if (
    link &&
    !withinRateLimit(
      `booking-answer-view:${link.entryId}:${link.userId}`,
      VIEW_LIMIT,
    )
  )
    return (
      <Step
        title={strings.busyTitle}
        description={strings.busyBody}
      />
    );
  const view = link ? await bookingAnswerView(link) : null;
  if (!view)
    return (
      <Step
        title={strings.invalidTitle}
        description={strings.invalidBody}
      />
    );

  const say = (template: string) =>
    formatMessage(
      template,
      { who: view.own ? "own" : "other", name: view.riderFirstName },
      language,
    );
  const { title, body, offers } = screenOf(view, strings, wanted(answer));
  const locale = resolveLocale(head.get("accept-language"));
  const facts = [
    {
      label: strings.when,
      lines: [
        formatLongDateWithWeekday(
          calendarDate(view.startsAt, view.timeZone),
          locale,
        ),
        formatTimeRange(view.startsAt, view.endsAt, locale, view.timeZone),
      ],
    },
    ...(view.place ? [{ label: strings.where, lines: [view.place] }] : []),
    { label: strings.chapter, lines: [view.chapterName] },
  ];
  const { generic, ...errors } = strings.errors;

  return (
    <Step
      title={say(title)}
      description={say(body)}
      action={
        offers.length ? (
          <AnswerButtons
            token={token}
            offers={offers}
            errors={{
              generic,
              rateLimited: errors.rateLimited,
              rideFull: errors.rideFull,
              pleasureLimit: errors.rideFull,
              riderBooked: errors.riderBooked,
              rideClosed: errors.unavailable,
              unknownPassenger: errors.unavailable,
              unknownRide: errors.unavailable,
            }}
          />
        ) : null
      }
    >
      <dl className="flex flex-col gap-4 rounded-2xl border border-line bg-paper p-5">
        {facts.map(({ label, lines }) => (
          <div
            key={label}
            className="flex flex-col gap-1.25"
          >
            <dt className="text-2sm text-ink-soft">{label}</dt>
            {lines.map((line) => (
              <dd
                key={line}
                className="text-base font-medium break-words"
              >
                {line}
              </dd>
            ))}
          </div>
        ))}
      </dl>
      {offers.length ? (
        <p className="mt-4 text-sm text-ink-soft">
          {[
            view.bothWays ? strings.bothWays : null,
            offers.some((offer) => offer.answer === "declined")
              ? strings.onlySpot
              : null,
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      ) : null}
    </Step>
  );
}

const wanted = (answer: string | string[] | undefined) =>
  BOOKING_ANSWERS.find((name) => name === answer) ?? "accepted";

type Offer = { answer: BookingAnswerName; label: string };
type Strings = Awaited<
  ReturnType<typeof getDictionary>
>["passenger"]["rides"]["answer"];

function screenOf(
  { state }: BookingAnswerView,
  strings: Strings,
  first: BookingAnswerName,
): { title: string; body: string; offers: Offer[] } {
  switch (state) {
    case "awaiting": {
      const offers: Offer[] = [
        { answer: "accepted", label: strings.accept },
        { answer: "declined", label: strings.decline },
      ];
      return {
        title: strings.askTitle,
        body: strings.askBody,
        offers: first === "declined" ? offers.reverse() : offers,
      };
    }
    case "accepted":
      return {
        title: strings.acceptedTitle,
        body: strings.acceptedBody,
        offers: [{ answer: "declined", label: strings.declineAfter }],
      };
    case "declined":
      return {
        title: strings.declinedTitle,
        body: strings.declinedBody,
        offers: [{ answer: "accepted", label: strings.acceptAfter }],
      };
    case "full":
      return {
        title: strings.declinedTitle,
        body: strings.fullBody,
        offers: [],
      };
    case "cancelled":
      return {
        title: strings.cancelledTitle,
        body: strings.cancelledBody,
        offers: [],
      };
    case "started":
    case "gone":
      return {
        title: strings.startedTitle,
        body: strings.startedBody,
        offers: [],
      };
  }
}
