import "server-only";
import { rides } from "@/features/rides";
import { addDays, firstDayOfWeek, startOfWeek } from "@/lib/calendar";
import { getNotationLocale } from "@/lib/i18n";
import { calendarTimeZone } from "./calendar-scope";
import { readWeekAnchor } from "./week-param";

export async function readCalendarWeek({
  week,
  zones,
  chapterIds,
}: {
  week: string | string[] | undefined;
  zones: Parameters<typeof calendarTimeZone>[0];
  chapterIds: string[];
}) {
  const locale = await getNotationLocale();
  const weekStartsOn = firstDayOfWeek(locale);
  const { timeZone, label } = calendarTimeZone(zones, locale);
  const now = new Date();
  const anchor = readWeekAnchor(week, timeZone, weekStartsOn, now);
  const weekStart = startOfWeek(anchor, timeZone, weekStartsOn);
  const weekRides = await rides.listRidesInRange(
    chapterIds,
    weekStart,
    addDays(weekStart, 7, timeZone),
  );
  return {
    locale,
    weekStartsOn,
    timeZone,
    label,
    now,
    anchor,
    rides: weekRides,
  };
}
