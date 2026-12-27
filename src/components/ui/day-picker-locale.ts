import { da, de, enGB, enUS, hr, nl, sv } from "react-day-picker/locale";
import type { Locale } from "@/lib/format";

const BY_LANGUAGE = { da, de, hr, nl, sv };

export const dayPickerLocale = (language: string, notation: Locale) =>
  Object.hasOwn(BY_LANGUAGE, language)
    ? BY_LANGUAGE[language as keyof typeof BY_LANGUAGE]
    : notation === "en-US"
      ? enUS
      : enGB;

export type DayPickerLocale = ReturnType<typeof dayPickerLocale>;
