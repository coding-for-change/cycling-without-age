import { LOCALE_LABELS, locales, type Locale } from "@/lib/i18n/locales";

export const BROWSER_LANGUAGE = "browser";
export type LanguageChoice = Locale | typeof BROWSER_LANGUAGE;

export const languageOptions = (
  browserLabel: string,
): { value: LanguageChoice; label: string }[] => [
  { value: BROWSER_LANGUAGE, label: browserLabel },
  ...locales.map((locale) => ({
    value: locale,
    label: LOCALE_LABELS[locale].name,
  })),
];

export const localeOf = (choice: LanguageChoice): Locale | null =>
  choice === BROWSER_LANGUAGE ? null : choice;
