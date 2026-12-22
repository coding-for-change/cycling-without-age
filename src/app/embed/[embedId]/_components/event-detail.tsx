import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  CalendarX2,
  MapPin,
} from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { RichText } from "@/components/markdown";
import { Button } from "@/components/ui/button";
import { googleMapsUrl } from "@/lib/geo";
import type { Dictionary } from "@/lib/i18n";
import { formatMessage } from "@/lib/i18n/format";
import type { EventView } from "../_lib/present";
import type { EmbedWords } from "../_lib/words";
import { EventBadge } from "./event-card";
import { EventPhotos } from "./event-photos";

export const BackLink = ({ href, label }: { href: string; label: string }) => (
  <Button
    asChild
    variant="ghost"
    className="-ml-3 h-11 self-start"
  >
    <Link href={href}>
      <ArrowLeft aria-hidden />
      {label}
    </Link>
  </Button>
);

export function EventUnavailable({
  backHref,
  strings,
}: {
  backHref: string;
  strings: Dictionary["embed"]["detail"];
}) {
  return (
    <EmptyState
      icon={CalendarX2}
      title={strings.unavailableTitle}
      action={
        <Button
          asChild
          variant="outline"
          className="h-11 px-5"
        >
          <Link href={backHref}>{strings.back}</Link>
        </Button>
      }
    >
      {strings.unavailable}
    </EmptyState>
  );
}

export function EventDetail({
  view,
  backHref,
  words,
}: {
  view: EventView;
  backHref: string;
  words: EmbedWords;
}) {
  const strings = words.dict.embed.detail;
  const maps = googleMapsUrl({
    address: [view.place, view.address].filter(Boolean).join(", "),
    latitude: null,
    longitude: null,
  });
  const newTab = <span className="sr-only"> ({strings.newTab})</span>;

  return (
    <article className="flex flex-col gap-3">
      <BackLink
        href={backHref}
        label={strings.back}
      />
      <div className="grid grid-cols-1 items-start gap-5 @min-[40rem]:grid-cols-2 @min-[40rem]:gap-8">
        <EventPhotos
          photoIds={view.photoIds}
          title={view.title}
        />
        <div className="flex min-w-0 flex-col gap-5">
          <header className="flex flex-col gap-1.25">
            <p className="text-sm font-medium text-ink-soft">
              {formatMessage(
                strings.organiser,
                { chapter: view.chapter },
                words.language,
              )}
            </p>
            <h1 className="text-2xl tracking-tight wrap-anywhere">
              {view.title}
            </h1>
            <EventBadge
              view={view}
              strings={words.dict.embed.card}
            />
          </header>
          <dl className="flex flex-col gap-3 text-base">
            <div className="flex items-start gap-3">
              <dt>
                <CalendarClock
                  aria-hidden
                  className="mt-1 size-4"
                />
                <span className="sr-only">{strings.when}</span>
              </dt>
              <dd>
                <time dateTime={view.startsAt}>
                  {view.date} ·{" "}
                  <span className="inline-block tabular-nums">{view.time}</span>
                </time>
              </dd>
            </div>
            {view.place || view.address ? (
              <div className="flex items-start gap-3">
                <dt>
                  <MapPin
                    aria-hidden
                    className="mt-1 size-4"
                  />
                  <span className="sr-only">{strings.where}</span>
                </dt>
                <dd className="min-w-0 wrap-anywhere">
                  {view.place ? <p>{view.place}</p> : null}
                  {view.address && view.address !== view.place ? (
                    <p className="text-ink-soft">{view.address}</p>
                  ) : null}
                  {maps ? (
                    <a
                      href={maps}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center gap-1.25 text-sm underline underline-offset-2"
                    >
                      {strings.maps}
                      {newTab}
                      <ArrowUpRight
                        aria-hidden
                        className="size-4"
                      />
                    </a>
                  ) : null}
                </dd>
              </div>
            ) : null}
          </dl>
          {view.description ? (
            <RichText
              text={view.description}
              className="text-base wrap-anywhere"
            />
          ) : null}
          {view.phase === "upcoming" && !view.full ? (
            <Button
              asChild
              variant="brand"
              size="hero"
            >
              <a
                href={`/passenger/rides/${encodeURIComponent(view.id)}`}
                target="_blank"
                rel="noopener"
              >
                {strings.book}
                {newTab}
              </a>
            </Button>
          ) : null}
          {view.phase === "past" ? (
            <p className="border-t border-line pt-5 text-ink-soft">
              {strings.pastNotice}
            </p>
          ) : null}
        </div>
      </div>
    </article>
  );
}
