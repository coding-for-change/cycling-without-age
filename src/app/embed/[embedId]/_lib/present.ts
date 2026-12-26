import { calendarDate, dayKey, sameDay } from "@/lib/calendar";
import {
  formatDayOfMonth,
  formatMonthName,
  formatLongDateWithWeekday,
  formatTime,
  formatTimeRange,
  formatWeekday,
  formatWeekdayDayMonthShort,
} from "@/lib/format";
import { formatMessage } from "@/lib/i18n/format";
import type { PublicEmbedEvent } from "@/use-cases/public-embed";
import type { EmbedWords } from "./words";

const zoneFormatters = new Map<string, Intl.DateTimeFormat>();

function zoneName(at: Date, locale: string, timeZone: string) {
  const key = `${locale}|${timeZone}`;
  let formatter = zoneFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      timeZone,
      timeZoneName: "short",
    });
    zoneFormatters.set(key, formatter);
  }
  return (
    formatter.formatToParts(at).find((part) => part.type === "timeZoneName")
      ?.value ?? timeZone
  );
}

export type EventView = {
  id: string;
  title: string;
  description: string | null;
  chapter: string;
  day: string;
  startsAt: string;
  weekday: string;
  dayOfMonth: string;
  month: string;
  date: string;
  time: string;
  startTime: string;
  place: string | null;
  address: string | null;
  photoIds: string[];
  phase: PublicEmbedEvent["phase"];
  full: boolean;
  seats: string | null;
};

export function present(
  event: PublicEmbedEvent,
  { dict, language, notation }: EmbedWords,
  withZone: boolean,
): EventView {
  const { startsAt, endsAt, chapter } = event;
  const { timeZone } = chapter;
  const day = calendarDate(startsAt, timeZone);
  const range = sameDay(startsAt, endsAt, timeZone)
    ? formatTimeRange(startsAt, endsAt, notation, timeZone)
    : `${formatTime(startsAt, notation, timeZone)} – ${formatWeekdayDayMonthShort(calendarDate(endsAt, timeZone), notation)}, ${formatTime(endsAt, notation, timeZone)}`;
  const open = event.phase === "upcoming" ? event.seatsLeft : null;

  return {
    id: event.id,
    title:
      event.title?.trim() ||
      formatMessage(
        dict.embed.card.eventIn,
        { chapter: chapter.name },
        language,
      ),
    description: event.description?.trim() || null,
    chapter: chapter.name,
    day: dayKey(startsAt, timeZone),
    startsAt: startsAt.toISOString(),
    weekday: formatWeekday(day, notation, "short"),
    dayOfMonth: formatDayOfMonth(day, notation),
    month: formatMonthName(day, notation),
    date: formatLongDateWithWeekday(day, notation),
    time: withZone
      ? `${range} ${zoneName(startsAt, notation, timeZone)}`
      : range,
    startTime: formatTime(startsAt, notation, timeZone),
    place: event.locationName?.trim() || null,
    address: event.locationAddress?.trim() || null,
    photoIds: event.photoIds,
    phase: event.phase,
    full: open === 0,
    seats: open
      ? formatMessage(dict.embed.card.seatsLeft, { count: open }, language)
      : null,
  };
}
