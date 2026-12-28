"use client";

import { useState, type ReactNode } from "react";

/** One line in place of a message, until the reader asks to see it. */
export function CollapsedMessage({
  label,
  show,
  children,
}: {
  label: string;
  show: string;
  children: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  if (shown) return children;

  return (
    <p className="flex min-h-9 items-center gap-1.5 pl-10 text-2sm text-ink-faint">
      <span className="min-w-0 truncate">{label}</span>
      <button
        type="button"
        onClick={() => setShown(true)}
        className="min-h-9 shrink-0 px-1 text-ink-soft underline underline-offset-2 hover:text-ink"
      >
        {show}
      </button>
    </p>
  );
}
