import en from "@/messages/errors/en.json";
import da from "@/messages/errors/da.json";
import de from "@/messages/errors/de.json";
import sv from "@/messages/errors/sv.json";
import nl from "@/messages/errors/nl.json";
import hr from "@/messages/errors/hr.json";
import { currentClientLocale } from "./client-locale";
import type { Locale } from "./locales";

export type ErrorStrings = typeof en;
export type ReportProblemStrings = ErrorStrings["drawer"];

const ERROR_STRINGS: Record<Locale, ErrorStrings> = {
  en,
  de,
  da,
  sv,
  nl,
  hr,
};

// The root boundary replaces <html>, so its lang attribute is back to the
// default — the cookie is the only locale that survives a global error.
export const currentErrorLocale = currentClientLocale;

export const errorStrings = (
  locale: Locale = currentErrorLocale(),
): ErrorStrings => ERROR_STRINGS[locale];
