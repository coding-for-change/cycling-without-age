import { headers } from "next/headers";
import { getLocale } from "@/lib/i18n";
import { loadMessages, type Dictionary } from "@/lib/i18n/messages";
import type { Locale } from "@/lib/i18n/locales";
import {
  FALLBACK_LOCALE,
  resolveLocale,
  type Locale as Notation,
} from "@/lib/format";

export type EmbedWords = {
  dict: Dictionary;
  language: Locale;
  notation: Notation;
};

const notationOf = (language: Locale, accepted: string | null): Notation => {
  const visitor = resolveLocale(accepted);
  if (visitor.startsWith(`${language}-`)) return visitor;
  return language === "en" ? FALLBACK_LOCALE : resolveLocale(language);
};

export async function embedWords(fixed: Locale | null): Promise<EmbedWords> {
  const language = fixed ?? (await getLocale());
  const [dict, head] = await Promise.all([loadMessages(language), headers()]);
  return {
    dict,
    language,
    notation: notationOf(language, head.get("accept-language")),
  };
}
