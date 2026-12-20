import { defaultLocale, hasLocale, type Locale } from "./locales";

const normalise = (value: string | null | undefined): Locale | null => {
  const candidate = (value ?? "").slice(0, 2).toLowerCase();
  return hasLocale(candidate) ? candidate : null;
};

export function currentClientLocale(): Locale {
  if (typeof document === "undefined") return defaultLocale;
  const cookie = /(?:^|;\s*)NEXT_LOCALE=([^;]*)/.exec(document.cookie)?.[1];
  return (
    normalise(cookie ? decodeURIComponent(cookie) : null) ??
    normalise(document.documentElement.lang) ??
    normalise(navigator.language) ??
    defaultLocale
  );
}
