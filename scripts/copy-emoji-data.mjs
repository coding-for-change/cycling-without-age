// node scripts/copy-emoji-data.mjs
// Runs before `next dev` and `next build`: copies the emoji picker's data from emojibase-data
// into public/emoji/, so the picker never fetches it from a CDN.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const LOCALES = ["en", "de", "da", "sv", "nl"];
const FILES = ["data.json", "messages.json"];
const OUT_DIR = "public/emoji";

const source = dirname(
  createRequire(import.meta.url).resolve("emojibase-data/package.json"),
);

for (const locale of LOCALES) {
  mkdirSync(join(OUT_DIR, locale), { recursive: true });
  for (const file of FILES)
    copyFileSync(join(source, locale, file), join(OUT_DIR, locale, file));
}
