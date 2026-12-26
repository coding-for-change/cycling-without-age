"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { EmbedLayout } from "@/features/embeds/schemas";
import type { Dictionary } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { SEARCH_MAX } from "../_lib/query";
import { useEmbedNavigation } from "./embed-navigation";
import { LayoutSwitch, TenseSwitch } from "./layout-switch";

const DEBOUNCE_MS = 300;

const CHIP =
  "relative flex h-10 shrink-0 cursor-pointer items-center gap-1.25 rounded-md border px-3 text-sm whitespace-nowrap shadow-xs has-focus-visible:ring-2 has-focus-visible:ring-ink";

const chipClass = (active: boolean) =>
  cn(
    CHIP,
    active
      ? "border-mint-ink bg-mint-tint font-medium text-ink"
      : "border-input bg-transparent text-ink-soft hover:text-ink",
  );

function SelectChip({
  name,
  label,
  all,
  value,
  options,
  onSelect,
}: {
  name: string;
  label: string;
  all: string;
  value: string | null;
  options: { value: string; label: string }[];
  onSelect: (value: string | null) => void;
}) {
  const selected = options.find((option) => option.value === value);
  return (
    <div className={chipClass(Boolean(selected))}>
      <span
        aria-hidden
        className="max-w-48 truncate"
      >
        {selected?.label ?? all}
      </span>
      <ChevronDown
        aria-hidden
        className="size-4 shrink-0"
      />
      <select
        name={name}
        aria-label={label}
        value={value ?? ""}
        onChange={(event) => onSelect(event.target.value || null)}
        className="absolute inset-0 size-full cursor-pointer appearance-none text-base opacity-0"
      >
        <option value="">{all}</option>
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
          >
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function SearchField({ labels }: { labels: Dictionary["embed"]["filters"] }) {
  const { query, navigate } = useEmbedNavigation();
  const [text, setText] = useState(query.q);
  const [applied, setApplied] = useState(query.q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  if (applied !== query.q) {
    setApplied(query.q);
    if (query.q !== text.trim()) setText(query.q);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="relative min-w-0 flex-1 basis-full @min-[30rem]:basis-56">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-soft"
      />
      <Input
        type="search"
        name="q"
        value={text}
        maxLength={SEARCH_MAX}
        aria-label={labels.search}
        placeholder={labels.searchPlaceholder}
        className="h-10 pl-9"
        onChange={(event) => {
          const value = event.target.value;
          setText(value);
          clearTimeout(timer.current);
          timer.current = setTimeout(
            () => navigate({ q: value.trim() }),
            DEBOUNCE_MS,
          );
        }}
      />
    </div>
  );
}

export function FilterBar({
  layout,
  chapters,
  months,
  strings,
}: {
  layout: EmbedLayout;
  chapters: { id: string; name: string }[];
  months: { value: string; label: string }[];
  strings: Pick<Dictionary["embed"], "tense" | "views" | "filters">;
}) {
  const { embedId, query, navigate } = useEmbedNavigation();
  const labels = strings.filters;
  const calendar = (query.view ?? layout) === "calendar";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {calendar ? <span /> : <TenseSwitch labels={strings.tense} />}
        <LayoutSwitch
          layout={layout}
          labels={strings.views}
        />
      </div>
      <form
        action={`/embed/${embedId}`}
        method="get"
        role="search"
        aria-label={labels.label}
        className="flex flex-wrap items-center gap-3 @min-[30rem]:gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const q = new FormData(event.currentTarget).get("q");
          navigate({ q: String(q ?? "").trim() });
        }}
      >
        {query.tense === "past" ? (
          <input
            type="hidden"
            name="tense"
            value="past"
          />
        ) : null}
        {query.view ? (
          <input
            type="hidden"
            name="view"
            value={query.view}
          />
        ) : null}
        {query.preview ? (
          <input
            type="hidden"
            name="preview"
            value="1"
          />
        ) : null}
        <SearchField labels={labels} />
        {calendar && query.month ? (
          <input
            type="hidden"
            name="month"
            value={query.month}
          />
        ) : null}
        <div className="-mx-4 flex max-w-[calc(100%+2rem)] scrollbar-none items-center gap-2 overflow-x-auto px-4 py-0.5 empty:hidden @min-[30rem]:mx-0 @min-[30rem]:max-w-full @min-[30rem]:flex-wrap @min-[30rem]:overflow-visible @min-[30rem]:p-0">
          {chapters.length > 1 ? (
            <SelectChip
              name="chapter"
              label={labels.chapter}
              all={labels.allChapters}
              value={query.chapter}
              options={chapters.map(({ id, name }) => ({
                value: id,
                label: name,
              }))}
              onSelect={(chapter) => navigate({ chapter })}
            />
          ) : null}
          {calendar ? null : (
            <SelectChip
              name="month"
              label={labels.month}
              all={labels.allMonths}
              value={query.month}
              options={months}
              onSelect={(month) => navigate({ month })}
            />
          )}
          {calendar || query.tense === "upcoming" ? (
            <label className={chipClass(query.seats)}>
              <input
                type="checkbox"
                name="seats"
                value="1"
                checked={query.seats}
                onChange={(event) => navigate({ seats: event.target.checked })}
                className="peer absolute inset-0 size-full cursor-pointer opacity-0"
              />
              <Check
                aria-hidden
                className="hidden size-4 peer-checked:block"
              />
              {labels.seats}
            </label>
          ) : null}
        </div>
        <noscript>
          <Button
            type="submit"
            variant="outline"
            className="h-10"
          >
            {labels.apply}
          </Button>
        </noscript>
      </form>
    </div>
  );
}
