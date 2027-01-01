"use client";

import { EmojiPicker, type Locale as EmojiLocale } from "frimousse";
import { Search } from "lucide-react";
import { isSingleEmoji } from "../schemas";

const EMOJI_LOCALES: readonly EmojiLocale[] = ["en", "de", "da", "sv", "nl"];

const emojiLocale = (language: string): EmojiLocale =>
  EMOJI_LOCALES.find((locale) => locale === language) ?? "en";

export type ReactionPickerStrings = {
  search: string;
  loading: string;
  empty: string;
};

export default function ReactionPicker({
  language,
  strings,
  onPick,
}: {
  language: string;
  strings: ReactionPickerStrings;
  onPick: (emoji: string) => void;
}) {
  return (
    <EmojiPicker.Root
      locale={emojiLocale(language)}
      emojibaseUrl="/emoji"
      columns={8}
      onEmojiSelect={({ emoji }) => {
        if (isSingleEmoji(emoji)) onPick(emoji);
      }}
      className="isolate flex h-80 w-full flex-col"
    >
      <label className="mx-2 mb-2 flex min-h-11 items-center gap-2 rounded-full bg-canvas-deep px-3 text-sm text-ink-soft focus-within:ring-2 focus-within:ring-ink">
        <Search
          aria-hidden
          className="size-4 shrink-0"
        />
        <EmojiPicker.Search
          autoFocus
          placeholder={strings.search}
          aria-label={strings.search}
          className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-faint md:text-sm"
        />
      </label>
      <EmojiPicker.Viewport className="relative flex-1 outline-none">
        <EmojiPicker.Loading className="absolute inset-0 grid place-items-center text-sm text-ink-faint">
          {strings.loading}
        </EmojiPicker.Loading>
        <EmojiPicker.Empty className="absolute inset-0 grid place-items-center text-sm text-ink-faint">
          {strings.empty}
        </EmojiPicker.Empty>
        <EmojiPicker.List
          className="pb-2 select-none"
          components={{
            CategoryHeader: ({ category, ...props }) => (
              <div
                {...props}
                className="bg-canvas px-3 pt-3 pb-1 text-xs font-medium text-ink-soft"
              >
                {category.label}
              </div>
            ),
            Row: ({ children, ...props }) => (
              <div
                {...props}
                className="scroll-my-1 px-1"
              >
                {children}
              </div>
            ),
            Emoji: ({ emoji, ...props }) => (
              <button
                {...props}
                className="grid size-11 place-items-center rounded-xl text-2xl data-active:bg-canvas-deep"
              >
                {emoji.emoji}
              </button>
            ),
          }}
        />
      </EmojiPicker.Viewport>
    </EmojiPicker.Root>
  );
}
