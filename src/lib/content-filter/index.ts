import { FLAGGED_WORDS } from "./words";

const flagged = new Set(FLAGGED_WORDS);

/**
 * The first flagged word in a text, as it was written, or null. Only a whole
 * word that matches exactly counts, so a typo or a longer word never does. The
 * words of all languages apply to every text: nobody says which one they use.
 * Imported by server code only: the list has no business in the browser.
 */
export function findFlaggedWord(text: string): string | null {
  const words = text.normalize("NFC").match(/[\p{L}\p{M}]+/gu) ?? [];
  return words.find((word) => flagged.has(word.toLowerCase())) ?? null;
}

export const hasFlaggedWord = (text: string) => findFlaggedWord(text) !== null;
