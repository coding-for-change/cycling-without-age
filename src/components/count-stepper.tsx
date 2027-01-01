"use client";

import { Minus, Plus } from "lucide-react";
import { ReasonButton } from "@/components/reason-button";
import { haptics } from "@/lib/native/haptics";
import { cn } from "@/lib/utils";

const STEP_BUTTON =
  "h-full w-9 rounded-none text-ink-soft first:rounded-l-lg last:rounded-r-lg hover:bg-canvas-deep focus-visible:ring-2 focus-visible:ring-ink focus-visible:outline-none";

export function CountStepper({
  value,
  min,
  max,
  onChange,
  label,
  fewer,
  more,
  minReason,
  className,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
  label: string;
  fewer: string;
  more: string;
  minReason?: string | null;
  className?: string;
}) {
  const step = (by: number) => {
    onChange(value + by);
    haptics.selectionChanged();
  };

  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex h-9 w-fit items-center rounded-lg border border-line text-2sm",
        className,
      )}
    >
      <ReasonButton
        type="button"
        variant="ghost"
        size="icon"
        aria-label={fewer}
        disabled={value <= min && !minReason}
        reason={value <= min ? minReason : null}
        onClick={() => step(-1)}
        className={STEP_BUTTON}
      >
        <Minus
          aria-hidden
          className="size-3.5"
        />
      </ReasonButton>
      <span
        aria-live="polite"
        className="min-w-8 text-center tabular-nums"
      >
        {value}
      </span>
      <ReasonButton
        type="button"
        variant="ghost"
        size="icon"
        aria-label={more}
        disabled={value >= max}
        onClick={() => step(1)}
        className={STEP_BUTTON}
      >
        <Plus
          aria-hidden
          className="size-3.5"
        />
      </ReasonButton>
    </div>
  );
}
