import { cacheLife } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { chapters } from "@/features/chapters";
import { chat } from "@/features/chat";
import { membership } from "@/features/membership";
import { passengers } from "@/features/passengers";
import {
  answerStanding,
  rides,
  type PassengerRideDetailRow,
} from "@/features/rides";
import { perspectiveViewerSession } from "@/lib/auth-guards";
import { chapterContact } from "@/lib/chapter-contact";
import { signInHref } from "@/lib/redirects";
import { resolveLocale, wordsLocale } from "@/lib/format";
import { getDictionary, getLocale, type Dictionary } from "@/lib/i18n";
import type { Locale as UiLocale } from "@/lib/i18n/locales";
import { fullName } from "@/lib/utils";
import { MEMBER_LIFE } from "../../../../_components/instant";
import { BookingAnswers } from "./booking-answers";
import { bookingQuestions } from "./booking-questions";
import { DeclinedRide } from "./declined-ride";
import { cancelSpotLabels } from "./cancel-spot-labels";
import { EventBookingBar } from "./event-booking-bar";
import { EventDetail } from "./event-detail";
import { EventInvite, seatLabels } from "./event-invite";
import { GuestEvent } from "./guest-event";
import { PersonalRide, RideState } from "./personal-ride";
import { pilotFaces } from "./pilot-faces";
import { SeatAnswers } from "./seat-answers";

export async function RideDetail({
  params,
}: {
  params: Promise<{ rideId: string }>;
}) {
  const { rideId } = await params;
  return <PassengerRide rideId={rideId} />;
}

async function PassengerRide({ rideId }: { rideId: string }) {
  "use cache: private";
  cacheLife(MEMBER_LIFE);

  const session = await perspectiveViewerSession("passenger");
  if (!session) {
    const [event, dict, head] = await Promise.all([
      rides.getPublicEvent(rideId),
      getDictionary(),
      headers(),
    ]);
    if (!event) redirect(signInHref(`/passenger/rides/${rideId}`));
    return (
      <GuestEvent
        event={event}
        dict={dict}
        locale={resolveLocale(head.get("accept-language"))}
      />
    );
  }
  const [mine, dict, language, head] = await Promise.all([
    passengers.listRidersOfAccount(session.user.id),
    getDictionary(),
    getLocale(),
    headers(),
  ]);
  const riderIds = mine.map((passenger) => passenger.id);
  const ride = await rides.getRideForPassengers(rideId, riderIds);
  const locale = resolveLocale(head.get("accept-language"));
  const words = wordsLocale(language);
  const declined = await rides.listDeclinedBookings(rideId, riderIds);
  const ownRider = new Set(
    mine
      .filter((rider) => rider.userId === session.user.id)
      .map((rider) => rider.id),
  );
  const answers = (
    <BookingAnswers
      questions={bookingQuestions(
        [
          ...(ride && ride.status === "scheduled" && ride.startsAt > new Date()
            ? ride.roster.filter((seat) => answerStanding(seat) === "awaiting")
            : []),
          ...declined,
        ],
        ownRider,
        dict.passenger.rides.answer,
        language,
      )}
      errors={{ ...dict.common.errors, ...dict.passenger.rides.seat.errors }}
    />
  );
  if (!ride) {
    const event = await rides.getAnnouncedEvent(rideId, [
      ...new Set(mine.map((rider) => rider.chapterId)),
    ]);
    if (event)
      return (
        <EventInvite
          event={event}
          riders={mine}
          dict={dict}
          language={language}
          locale={locale}
          words={words}
          answers={answers}
        />
      );
    if (!declined.length) redirect("/passenger/rides");
    return (
      <DeclinedRide
        ride={declined[0].ride}
        answers={answers}
        dict={dict}
        locale={locale}
        words={words}
      />
    );
  }

  const now = new Date();
  const ahead = ride.status === "scheduled" && ride.startsAt > now;
  const assigned = ride.assignments.filter(
    (assignment) => assignment.role === "pilot",
  );
  const [settings, wayThereOpen, wayBackOpen, chatId, faces, adminPhones] =
    await Promise.all([
      chapters.getSettings(ride.chapter.id),
      ride.returnLegOf
        ? rides.passengersCanOpen(ride.returnLegOf.id, riderIds)
        : false,
      ride.returnLeg
        ? rides.passengersCanOpen(ride.returnLeg.id, riderIds)
        : false,
      chat.getRideConversationId(ride.id, session.user.id),
      pilotFaces(
        session,
        assigned.map(({ user }) => ({ id: user.id, name: user.name })),
      ),
      ride.model !== "event" && ride.status === "scheduled"
        ? membership.listChapterAdminPhones(ride.chapter.id)
        : [],
    ]);

  const caretaking = ride.roster.some(
    ({ passenger }) => passenger && !ownRider.has(passenger.id),
  );
  const seated = ride.roster.flatMap(({ attendance, passenger }) =>
    attendance === "booked" && passenger ? [passenger.id] : [],
  );
  const cancelLabels = seated.length
    ? cancelSpotLabels(
        dict.passenger.rides.detail.cancelRide,
        seated,
        ownRider,
        language,
      )
    : null;
  const seats =
    ride.roster.length > 1 || caretaking ? (
      <Seats
        ride={ride}
        answerable={ahead && ride.roster.length > 1}
        dict={dict}
        language={language}
      />
    ) : null;

  if (ride.model === "event") {
    const booked = new Set(
      ride.roster.flatMap(({ passenger }) => (passenger ? [passenger.id] : [])),
    );
    const moreRiders = mine.filter(
      (rider) => rider.chapterId === ride.chapter.id && !booked.has(rider.id),
    );
    return (
      <EventDetail
        event={{
          id: ride.id,
          title: ride.title?.trim() || dict.calendar.models.event,
          photos: ride.photos,
          startsAt: ride.startsAt,
          endsAt: ride.endsAt,
          timeZone: ride.chapter.timeZone,
          chapterName: ride.chapter.name,
          place: {
            name: ride.locationName,
            address: ride.locationAddress,
            latitude: ride.latitude,
            longitude: ride.longitude,
          },
          description: ride.description,
          going: ride._count.roster,
          pilots: faces,
        }}
        dict={dict}
        locale={locale}
        words={words}
        chatId={chatId}
        action={
          ahead ? (
            <EventBookingBar
              rideId={ride.id}
              seatsLeft={rides.seatsLeft(ride)}
              bookable={
                ride.announced
                  ? moreRiders.map((rider) => ({
                      id: rider.id,
                      name: fullName(rider),
                    }))
                  : []
              }
              cancelLabels={cancelLabels}
              language={language}
              labels={dict.passenger.rides.events.bar}
              seatLabels={seatLabels(dict)}
            />
          ) : null
        }
        state={
          <>
            <RideState
              ride={ride}
              now={now}
              strings={dict.passenger.rides}
            />
            {answers}
          </>
        }
      >
        {seats}
      </EventDetail>
    );
  }

  const phones = Object.fromEntries(
    assigned.flatMap(({ user }) =>
      user.phoneNumber ? [[user.id, user.phoneNumber]] : [],
    ),
  );

  return (
    <PersonalRide
      ride={ride}
      pilots={faces}
      phones={phones}
      chatId={chatId}
      chapterEmail={settings.replyToEmail?.trim() || null}
      contact={chapterContact({
        chapterName: ride.chapter.name,
        phoneNumber: settings.phoneNumber,
        adminPhones,
        viewerId: session.user.id,
      })}
      wayThereOpen={wayThereOpen}
      wayBackOpen={wayBackOpen}
      cancelLabels={cancelLabels}
      answers={answers}
      now={now}
      seats={seats}
      dict={dict}
      locale={locale}
      words={words}
    />
  );
}

function Seats({
  ride,
  answerable,
  dict,
  language,
}: {
  ride: PassengerRideDetailRow;
  answerable: boolean;
  dict: Dictionary;
  language: UiLocale;
}) {
  const strings = dict.passenger.rides;
  return (
    <section className="flex flex-col gap-3 border-t border-line pt-5">
      <h2 className="text-base">{strings.detail.riders}</h2>
      <SeatAnswers
        rideId={ride.id}
        riders={ride.roster.flatMap(({ passenger, attendance }) =>
          passenger
            ? [
                {
                  passengerId: passenger.id,
                  name: fullName(passenger),
                  attendance,
                },
              ]
            : [],
        )}
        answerable={answerable}
        language={language}
        labels={{
          states: strings.seat.states,
          cancel: strings.seat.cancel,
          errors: { ...dict.common.errors, ...strings.seat.errors },
        }}
      />
    </section>
  );
}
