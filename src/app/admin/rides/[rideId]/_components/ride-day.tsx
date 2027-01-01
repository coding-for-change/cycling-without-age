import { rides } from "@/features/rides";
import { toPersonChoice } from "@/features/rides/components/crew-choices";
import { RiderList } from "@/features/rides/components/rider-list";
import {
  rideDayErrors,
  riderListStrings,
  walkUpStrings,
} from "@/features/rides/components/strings";
import { WalkUpDrawer } from "@/features/rides/components/walk-up-drawer";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/locales";
import { DetailSection } from "../../../_components/detail-page";
import { RidePilotAttendance } from "./ride-pilot-attendance";

type Ride = NonNullable<Awaited<ReturnType<typeof rides.getRideDetail>>>;

/**
 * Lifecycle 6: what an admin records about the day itself — riders who came
 * without a booking, and pilots who never came. The ride counts either way.
 */
export function RideDay({
  ride,
  scopeQuery,
  dict,
  language,
  now,
}: {
  ride: Ride;
  scopeQuery: string;
  dict: Dictionary;
  language: Locale;
  now: Date;
}) {
  const day = dict.rides.execution;
  const walkUps = ride.roster.filter((entry) => !entry.passenger);
  const pilots = ride.assignments.filter(
    (assignment) => assignment.role === "pilot",
  );

  return (
    <DetailSection
      title={day.onTheDay}
      description={day.onTheDayHint}
    >
      <div className="grid gap-3">
        <h3 className="text-2sm font-medium">{day.walkUp.badge}</h3>
        {walkUps.length ? (
          <RiderList
            compact
            rideId={ride.id}
            entries={walkUps.map((entry) => ({
              id: entry.id,
              name: entry.guestName ?? "",
              walkUp: true,
              attendance: entry.attendance,
            }))}
            walkUpsOpen
            language={language}
            labels={riderListStrings(dict)}
            empty={day.noRiders}
          />
        ) : null}
        <WalkUpDrawer
          rideId={ride.id}
          language={language}
          labels={walkUpStrings(dict)}
          triggerClassName="h-8 min-h-8 w-fit rounded-md text-2sm"
        />
      </div>

      {pilots.length && ride.startsAt <= now ? (
        <div className="grid gap-3">
          <h3 className="text-2sm font-medium">{day.pilots}</h3>
          <RidePilotAttendance
            rideId={ride.id}
            pilots={pilots.map(({ user, attendance }) => ({
              ...toPersonChoice(user),
              href: `/admin/members/${user.id}${scopeQuery}`,
              attendance,
            }))}
            language={language}
            labels={{
              attendance: day.pilotAttendance,
              noShow: day.pilotNoShow,
              noShowLabel: day.pilotNoShowLabel,
              marked: day.pilotNoShowMarked,
              cleared: day.pilotNoShowCleared,
              errors: rideDayErrors(dict),
            }}
          />
        </div>
      ) : null}
    </DetailSection>
  );
}
