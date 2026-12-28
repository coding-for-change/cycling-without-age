import type { ReactNode } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Accessibility, CalendarClock, TriangleAlert } from "lucide-react";
import { RichText } from "@/components/markdown";
import { Badge } from "@/components/ui/badge";
import type { DamageFormLabels } from "@/features/fleet/components/damage-form";
import { DamageReportDrawer } from "@/features/fleet/components/damage-report-drawer";
import { FileThumb } from "@/features/fleet/components/file-image";
import { StorageAccessCard } from "@/features/fleet/components/storage-access-card";
import {
  fleetCommon,
  storageAccessLabels,
} from "@/features/fleet/components/strings";
import { rides } from "@/features/rides";
import { DebriefForm } from "@/features/rides/components/debrief-form";
import { RiderList } from "@/features/rides/components/rider-list";
import {
  debriefStrings,
  riderListStrings,
  walkUpStrings,
} from "@/features/rides/components/strings";
import { WalkUpDrawer } from "@/features/rides/components/walk-up-drawer";
import { requirePerspective } from "@/lib/auth-guards";
import { fullName } from "@/lib/utils";
import { calendarDate } from "@/lib/calendar";
import {
  formatDateMedium,
  formatShortDateWithWeekday,
  formatTime,
  resolveLocale,
  wordsLocale,
  type Locale,
} from "@/lib/format";
import { trishawSummary } from "@/components/trishaw-summary";
import {
  getDictionary,
  getLocale,
  type Dictionary,
  type Locale as UiLocale,
} from "@/lib/i18n";
import { formatMessage } from "@/lib/i18n/format";
import { finishRideView } from "@/use-cases/finish-ride";
import { ChapterMail } from "../../../../../_components/chapter-mail";
import { ChapterPhones } from "../../../../../_components/chapter-phones";
import { DoneButton } from "./done-button";

type View = NonNullable<Awaited<ReturnType<typeof finishRideView>>>;
type Entry = View["trishaws"][number];

export async function FinishRide({
  params,
}: {
  params: Promise<{ rideId: string }>;
}) {
  const [{ rideId }, session] = await Promise.all([
    params,
    requirePerspective("pilot"),
  ]);
  const [view, dict, language, head] = await Promise.all([
    finishRideView(rideId, session.user.id),
    getDictionary(),
    getLocale(),
    headers(),
  ]);
  if (!view) notFound();

  const locale = resolveLocale(head.get("accept-language"));
  const words = wordsLocale(language);
  const { finish } = dict.fleet;
  const common = fleetCommon(dict);
  const { ride } = view;
  const zone = ride.chapter.timeZone;
  const day = dict.rides.execution;
  const now = new Date();
  const walkUpsOpen = rides.walkUpsOpen(ride, "pilot", now);
  const { detail } = dict.pilot.rides;

  const damageLabels: DamageFormLabels = {
    ...common.damage,
    gallery: { ...common.gallery, errors: common.errors },
    errors: common.errors,
  };

  return (
    <>
      <header className="flex flex-col gap-1.25">
        <h1 className="text-2xl tracking-tight md:text-3xl">{finish.title}</h1>
        <p className="text-ink-soft">{finish.intro}</p>
      </header>

      <section
        aria-label={finish.ride}
        className="bg-mint-tint flex items-start gap-3 rounded-2xl p-4"
      >
        <CalendarClock
          aria-hidden
          className="text-ink mt-0.5 size-5 shrink-0"
        />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-medium">
            {formatShortDateWithWeekday(
              calendarDate(ride.startsAt, zone),
              locale,
            )}
            {" · "}
            <time dateTime={ride.startsAt.toISOString()}>
              {formatTime(ride.startsAt, locale, zone)}
            </time>
            {" – "}
            <time dateTime={ride.endsAt.toISOString()}>
              {formatTime(ride.endsAt, locale, zone)}
            </time>
          </p>
          <p className="text-2sm text-ink-soft">
            {[ride.chapter.name, ride.locationName].filter(Boolean).join(" · ")}
          </p>
        </div>
      </section>

      {view.instructions?.trim() ? (
        <section className="flex flex-col gap-3">
          <SectionHeading>{finish.beforeYouLeave}</SectionHeading>
          <div className="border-line rounded-2xl border p-4">
            <RichText
              text={view.instructions}
              className="text-sm"
            />
          </div>
        </section>
      ) : null}

      {view.trishaws.length === 0 ? (
        <p className="text-2sm text-ink-soft border-line rounded-2xl border p-4">
          {finish.noTrishaws}
        </p>
      ) : (
        view.trishaws.map((entry) => (
          <TrishawReturn
            key={entry.trishaw.id}
            rideId={ride.id}
            entry={entry}
            dict={dict}
            damageLabels={damageLabels}
            locale={locale}
            language={language}
            words={words}
            timeZone={zone}
          />
        ))
      )}

      <section className="flex flex-col gap-3">
        <SectionHeading>{day.debrief.title}</SectionHeading>
        <p className="text-2sm text-ink-soft">{day.debrief.hint}</p>
        <div className="border-line rounded-2xl border p-4">
          <DebriefForm
            rideId={ride.id}
            functional={ride.model === "functional"}
            initial={view.debrief}
            notation={locale}
            labels={debriefStrings(dict)}
          />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <SectionHeading>{day.riders}</SectionHeading>
        <RiderList
          rideId={ride.id}
          entries={view.roster.map((entry) => ({
            id: entry.id,
            name: entry.passenger
              ? fullName(entry.passenger)
              : (entry.guestName ?? ""),
            walkUp: !entry.passenger,
            attendance: entry.attendance,
          }))}
          walkUpsOpen={walkUpsOpen}
          language={language}
          labels={riderListStrings(dict)}
          empty={walkUpsOpen ? day.noRiders : day.nobodyRode}
        />
        {walkUpsOpen ? (
          <WalkUpDrawer
            rideId={ride.id}
            language={language}
            labels={walkUpStrings(dict)}
            triggerClassName="w-full sm:w-fit"
          />
        ) : null}
      </section>

      <section className="flex flex-col gap-3">
        <SectionHeading>{finish.notHappened.title}</SectionHeading>
        <p className="text-2sm text-ink-soft">{finish.notHappened.body}</p>
        <ChapterPhones
          phones={view.adminPhones.filter(
            (phone) => phone.userId !== session.user.id,
          )}
          call={detail.call}
          words={words}
        />
        {view.chapterEmail ? (
          <ChapterMail
            email={view.chapterEmail}
            subject={formatMessage(
              finish.notHappened.subject,
              {
                date: formatDateMedium(
                  calendarDate(ride.startsAt, zone),
                  locale,
                ),
              },
              words,
            )}
            label={formatMessage(
              detail.cantMake.write,
              { chapter: ride.chapter.name },
              words,
            )}
          />
        ) : null}
      </section>

      <div className="mt-auto flex flex-col gap-3 pt-4">
        <DoneButton
          label={finish.done}
          thanks={finish.thanks}
        />
      </div>
    </>
  );
}

function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-ink-soft text-xs font-semibold tracking-wide uppercase">
      {children}
    </h2>
  );
}

function TrishawReturn({
  rideId,
  entry,
  dict,
  damageLabels,
  locale,
  language,
  words,
  timeZone,
}: {
  rideId: string;
  entry: Entry;
  dict: Dictionary;
  damageLabels: DamageFormLabels;
  locale: Locale;
  language: UiLocale;
  words: Locale;
  timeZone: string;
}) {
  const { trishaw, location, reported } = entry;
  const { finish, common } = dict.fleet;
  const summary = trishawSummary(trishaw, dict, words);
  const grounded = trishaw.damages.some((damage) => damage.grounding);

  return (
    <article className="border-line overflow-hidden rounded-2xl border">
      <div className="flex items-center gap-4 p-4">
        <FileThumb
          fileId={summary.photoFileId}
          alt={trishaw.name}
          size="lg"
        />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="truncate text-lg">{trishaw.name}</h2>
          <p className="text-2sm text-ink-soft flex flex-wrap items-center gap-x-1.25">
            {[summary.model, summary.seats].filter(Boolean).join(" · ")}
            {summary.wheelchair ? (
              <span className="inline-flex items-center gap-1">
                <span aria-hidden>·</span>
                <Accessibility
                  aria-hidden
                  className="size-3.5"
                />
                {common.wheelchair}
              </span>
            ) : null}
          </p>
          {grounded ? (
            <Badge className="bg-red-tint text-ink">
              <TriangleAlert
                aria-hidden
                className="text-red-ink"
              />
              {common.grounded}
            </Badge>
          ) : null}
        </div>
      </div>

      <div className="border-line flex flex-col gap-4 border-t p-4">
        <h3 className="text-sm font-semibold">{finish.returnTitle}</h3>
        {location ? (
          <StorageAccessCard
            location={location}
            pool={summary.isPool}
            withReturn
            labels={{ ...storageAccessLabels(dict), pool: common.pool }}
            words={words}
          />
        ) : (
          <p className="text-2sm text-ink-soft">{finish.noLocation}</p>
        )}
      </div>

      <div className="border-line flex flex-col gap-3 border-t p-4">
        {reported.length > 0 ? (
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold">{finish.reported}</h3>
            <ul className="flex flex-col gap-3">
              {reported.map((damage) => (
                <li
                  key={damage.id}
                  className="bg-canvas-deep flex items-start gap-3 rounded-xl p-3"
                >
                  {damage.photoFileId ? (
                    <FileThumb
                      fileId={damage.photoFileId}
                      alt=""
                      size="md"
                    />
                  ) : null}
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="text-2sm whitespace-pre-line">
                      {damage.description}
                    </p>
                    <p className="text-ink-soft flex flex-wrap items-center gap-x-1.25 text-xs">
                      <time dateTime={damage.reportedAt.toISOString()}>
                        {formatTime(damage.reportedAt, locale, timeZone)}
                      </time>
                      {damage.grounding ? (
                        <>
                          <span aria-hidden>·</span>
                          {common.grounded}
                        </>
                      ) : null}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <DamageReportDrawer
          rideId={rideId}
          locale={language}
          trishawId={trishaw.id}
          trishawName={trishaw.name}
          paramValue={trishaw.id}
          triggerClassName="border-line min-h-11 w-full rounded-full sm:w-fit"
          labels={{
            ...damageLabels,
            open: common.damage.report,
            title: formatMessage(
              finish.reportTitle,
              { name: trishaw.name },
              words,
            ),
            body: finish.reportBody,
          }}
        />
      </div>
    </article>
  );
}
