import type { BookingAnswerName } from "@/features/rides";
import type { Dictionary, Locale } from "@/lib/i18n";
import { formatMessage } from "@/lib/i18n/format";
import type { BookingQuestion } from "./booking-answers";

type Seat = {
  id: string;
  answer?: BookingAnswerName | null;
  attendance?: string;
  passenger: { id: string; firstName: string } | null;
};

export const bookingQuestions = (
  seats: Seat[],
  ownRider: ReadonlySet<string>,
  strings: Dictionary["passenger"]["rides"]["answer"],
  language: Locale,
): BookingQuestion[] =>
  seats.flatMap(({ id, passenger, answer }) => {
    if (!passenger) return [];
    const say = (template: string) =>
      formatMessage(
        template,
        {
          who: ownRider.has(passenger.id) ? "own" : "other",
          name: passenger.firstName,
        },
        language,
      );
    const accepted = say(strings.acceptedTitle);
    if (answer === "declined")
      return [
        {
          entryId: id,
          title: say(strings.declinedTitle),
          body: strings.declinedBody,
          offers: [
            { answer: "accepted", label: strings.acceptAfter, done: accepted },
          ],
        },
      ];
    return [
      {
        entryId: id,
        title: say(strings.askTitle),
        body: `${say(strings.askBody)} ${strings.onlySpot}`,
        offers: [
          { answer: "accepted", label: strings.accept, done: accepted },
          {
            answer: "declined",
            label: strings.decline,
            done: say(strings.declinedTitle),
          },
        ],
      },
    ];
  });
