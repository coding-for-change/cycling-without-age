export const locales = ["en", "da", "de", "sv", "nl", "hr"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

export const LOCALE_COOKIE = "NEXT_LOCALE";

export const LOCALE_PARAM = "lang";

export const hasLocale = (locale: string): locale is Locale =>
  (locales as readonly string[]).includes(locale);

/**
 * Endonyms — a language is always offered in its own words, so someone who
 * landed on the wrong one can still recognise theirs.
 */
export const LOCALE_LABELS: Record<Locale, { name: string }> = {
  en: { name: "English" },
  da: { name: "Dansk" },
  de: { name: "Deutsch" },
  sv: { name: "Svenska" },
  nl: { name: "Nederlands" },
  hr: { name: "Hrvatski" },
};

const COUNTRY_LOCALE: Record<string, Locale> = {
  DK: "da",
  DE: "de",
  AT: "de",
  SE: "sv",
  NL: "nl",
  HR: "hr",
};

export const localeOfCountry = (code: string): Locale =>
  COUNTRY_LOCALE[code.toUpperCase()] ?? defaultLocale;
