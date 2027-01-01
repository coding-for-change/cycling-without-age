import type { ReactNode } from "react";
import type { RideCalendarRow } from "@/features/rides";
import { rideHeadline } from "@/features/rides/components/ride-presentation";
import type { Locale } from "@/lib/format";
import type { Dictionary } from "@/lib/i18n";
import { MemberTitle } from "../../../../_components/member-title";
import { PersonalHeader } from "../../../../_components/ride-detail/personal-header";

/** A ride this account said no to: when it is, and the way back in. */
export function DeclinedRide({
  ride,
  answers,
  dict,
  locale,
  words,
}: {
  ride: RideCalendarRow;
  answers: ReactNode;
  dict: Dictionary;
  locale: Locale;
  words: Locale;
}) {
  const headline = rideHeadline(ride, dict.calendar, {
    rideTo: dict.calendar.card.rideTo,
    rideFrom: dict.calendar.card.rideFrom,
    words,
  });
  return (
    <>
      <MemberTitle title={headline} />
      <PersonalHeader
        title={headline}
        startsAt={ride.startsAt}
        endsAt={ride.endsAt}
        timeZone={ride.chapter.timeZone}
        locale={locale}
      />
      {answers}
    </>
  );
}
