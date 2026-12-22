import Link from "next/link";
import { Clock, MapPin, PartyPopper } from "lucide-react";
import { RichText } from "@/components/markdown";
import { Badge } from "@/components/ui/badge";
import { FileImage } from "@/features/fleet/components/file-image";
import type { Dictionary } from "@/lib/i18n";
import type { EventView } from "../_lib/present";

type CardStrings = Dictionary["embed"]["card"];

export function EventBadge({
  view,
  strings,
}: {
  view: EventView;
  strings: CardStrings;
}) {
  if (view.phase === "live")
    return <Badge className="bg-mint text-ink">{strings.live}</Badge>;
  if (view.full)
    return <Badge className="bg-grey-tint text-ink">{strings.full}</Badge>;
  if (view.seats)
    return <Badge className="bg-mint-tint text-ink">{view.seats}</Badge>;
  return null;
}

const placeLine = (view: EventView, showChapter: boolean) => {
  const place = view.place ?? view.address;
  const parts = showChapter ? [place, view.chapter] : [place];
  return [...new Set(parts.filter(Boolean))].join(", ");
};

const Place = ({
  view,
  showChapter,
}: {
  view: EventView;
  showChapter: boolean;
}) => {
  const line = placeLine(view, showChapter);
  return line ? (
    <p className="flex min-w-0 items-start gap-1.25 text-sm text-ink-soft">
      <MapPin
        aria-hidden
        className="mt-0.5 size-4 shrink-0"
      />
      <span className="min-w-0 wrap-anywhere">{line}</span>
    </p>
  ) : null;
};

const DateTile = ({ view }: { view: EventView }) => (
  <div
    aria-hidden
    className="flex size-14 shrink-0 flex-col overflow-hidden rounded-xl border border-line bg-paper text-center text-ink"
  >
    <span className="bg-mint py-0.5 text-xs leading-4 font-medium">
      {view.month}
    </span>
    <span className="grid flex-1 place-items-center font-display text-xl leading-none font-bold tabular-nums">
      {view.dayOfMonth}
    </span>
  </div>
);

const TitleLink = ({ view, href }: { view: EventView; href: string }) => (
  <h2 className="text-base leading-snug font-bold wrap-anywhere">
    <Link
      href={href}
      prefetch={false}
      className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-ink"
    >
      {view.title}
    </Link>
  </h2>
);

const When = ({ view }: { view: EventView }) => (
  <p className="text-sm text-ink-soft">
    <time dateTime={view.startsAt}>
      {view.date} ·{" "}
      <span className="inline-block tabular-nums">{view.time}</span>
    </time>
  </p>
);

const FRAME =
  "relative overflow-hidden rounded-2xl border border-line bg-paper transition-colors hover:bg-canvas-deep";

export function EventRow({
  view,
  href,
  strings,
  showChapter,
}: {
  view: EventView;
  href: string;
  strings: CardStrings;
  showChapter: boolean;
}) {
  const [photo] = view.photoIds;
  return (
    <article
      className={`${FRAME} flex items-start gap-4 p-4 @min-[30rem]:items-center`}
    >
      <DateTile view={view} />
      <div className="flex min-w-0 flex-1 flex-col gap-2 @min-[40rem]:flex-row @min-[40rem]:items-center @min-[40rem]:gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1.25">
          <TitleLink
            view={view}
            href={href}
          />
          <div className="flex flex-col gap-x-4 gap-y-1.25 @min-[40rem]:flex-row @min-[40rem]:flex-wrap">
            <p className="flex items-start gap-1.25 text-sm text-ink-soft">
              <Clock
                aria-hidden
                className="mt-0.5 size-4 shrink-0"
              />
              <time dateTime={view.startsAt}>
                <span className="sr-only">{view.date}, </span>
                <span aria-hidden>{view.weekday}, </span>
                <span className="inline-block tabular-nums">{view.time}</span>
              </time>
            </p>
            <Place
              view={view}
              showChapter={showChapter}
            />
          </div>
        </div>
        <div className="shrink-0 empty:hidden">
          <EventBadge
            view={view}
            strings={strings}
          />
        </div>
      </div>
      {photo ? (
        <FileImage
          fileId={photo}
          alt=""
          className="hidden size-20 shrink-0 rounded-xl object-cover @min-[30rem]:block"
        />
      ) : null}
    </article>
  );
}

export function EventTile({
  view,
  href,
  strings,
  showChapter,
}: {
  view: EventView;
  href: string;
  strings: CardStrings;
  showChapter: boolean;
}) {
  const [photo] = view.photoIds;
  return (
    <article className={`${FRAME} flex h-full flex-col`}>
      {photo ? (
        <FileImage
          fileId={photo}
          alt=""
          className="aspect-16/9 w-full"
        />
      ) : (
        <div
          aria-hidden
          className="flex aspect-16/9 w-full items-center justify-center bg-mint-tint text-mint-ink"
        >
          <PartyPopper className="size-8" />
        </div>
      )}
      <div className="flex flex-1 flex-col gap-1.25 p-4">
        <TitleLink
          view={view}
          href={href}
        />
        <When view={view} />
        <Place
          view={view}
          showChapter={showChapter}
        />
        {view.description ? (
          <div className="line-clamp-2 text-sm text-ink-soft">
            <RichText
              variant="preview"
              text={view.description}
            />
          </div>
        ) : null}
        <div className="mt-auto pt-1.25 empty:hidden">
          <EventBadge
            view={view}
            strings={strings}
          />
        </div>
      </div>
    </article>
  );
}
