import da from "@/messages/filter/da.json";
import de from "@/messages/filter/de.json";
import en from "@/messages/filter/en.json";
import hr from "@/messages/filter/hr.json";
import nl from "@/messages/filter/nl.json";
import sv from "@/messages/filter/sv.json";
import type { Locale } from "@/lib/i18n/locales";

/** Each language keeps its own list, edited in Tolgee and never translated. */
const LISTS: Record<Locale, { slursInThisLanguage: string }> = {
  en,
  da,
  de,
  sv,
  nl,
  hr,
};

export const FLAGGED_WORDS: readonly string[] = Object.values(LISTS).flatMap(
  ({ slursInThisLanguage }) =>
    slursInThisLanguage
      .split(",")
      .map((word) => word.trim().normalize("NFC").toLowerCase())
      .filter(Boolean),
);
