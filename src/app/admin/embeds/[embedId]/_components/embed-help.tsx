"use client";

import { CircleQuestionMark } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { Dictionary } from "@/lib/i18n";

export function EmbedHelp({
  labels,
}: {
  labels: Dictionary["admin"]["embeds"]["detail"]["code"]["help"];
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={labels.label}
          title={labels.label}
          className="-my-1 size-7 text-ink-soft hover:text-ink"
        >
          <CircleQuestionMark aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={16}
        aria-label={labels.label}
        className="grid max-h-(--radix-popover-content-available-height) w-96 max-w-[calc(100vw-2rem)] gap-4 overflow-y-auto rounded-xl text-2sm"
      >
        <div className="grid gap-1">
          <h3 className="text-2sm font-medium">{labels.how}</h3>
          <p className="text-ink-soft">{labels.howBody}</p>
        </div>
        <div className="grid gap-2">
          <h3 className="text-2sm font-medium">{labels.add}</h3>
          <ol className="grid gap-2">
            {Object.entries(labels.steps).map(([number, step]) => (
              <li
                key={number}
                className="flex gap-2 text-ink-soft"
              >
                <span
                  aria-hidden
                  className="grid size-5 shrink-0 place-items-center rounded-md bg-mint-tint text-xs font-medium text-ink tabular-nums"
                >
                  {number}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </div>
        <dl className="grid gap-2 border-t border-line pt-3">
          <div>
            <dt className="font-medium">{labels.wordpress}</dt>
            <dd className="text-ink-soft">{labels.wordpressBody}</dd>
          </div>
          <div>
            <dt className="font-medium">{labels.other}</dt>
            <dd className="text-ink-soft">{labels.otherBody}</dd>
          </div>
        </dl>
      </PopoverContent>
    </Popover>
  );
}
