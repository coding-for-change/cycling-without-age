import en from "@/messages/widgets/en.json";
import da from "@/messages/widgets/da.json";
import de from "@/messages/widgets/de.json";
import sv from "@/messages/widgets/sv.json";
import nl from "@/messages/widgets/nl.json";
import hr from "@/messages/widgets/hr.json";
import { currentClientLocale } from "./client-locale";
import type { Locale } from "./locales";

export type WidgetStrings = typeof en;

const WIDGET_STRINGS: Record<Locale, WidgetStrings> = {
  en,
  de,
  da,
  sv,
  nl,
  hr,
};

/**
 * Text for widgets that only exist in the browser and are built by a library
 * rather than rendered from props: the map's controls, the drag-and-drop
 * announcements. Never read during a server render, where the locale is unknown.
 */
export const widgetStrings = (
  locale: Locale = currentClientLocale(),
): WidgetStrings => WIDGET_STRINGS[locale];
