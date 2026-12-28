"use client";

import { useState, type ReactNode } from "react";

const LINK =
  "min-h-9 shrink-0 px-1 text-2sm text-ink-soft underline underline-offset-2 hover:text-ink";

/**
 * An empty bubble in place of a message, until the reader asks to see it. Once
 * it is open, `report` offers to report what they have just read.
 */
export function CollapsedMessage({
  label,
  show,
  report = null,
  children,
}: {
  label: string;
  show: string;
  report?: { label: string; onSelect: () => void } | null;
  children: ReactNode;
}) {
  const [shown, setShown] = useState(false);

  if (!shown)
    return (
      <p className="ml-10 flex w-fit max-w-[calc(100%-2.5rem)] items-center gap-1.5 rounded-[1.25rem] border border-dashed border-line px-3 text-2sm text-ink-soft">
        <span className="min-w-0 truncate">{label}</span>
        <button
          type="button"
          onClick={() => setShown(true)}
          className={LINK}
        >
          {show}
        </button>
      </p>
    );

  return (
    <>
      {children}
      {report ? (
        <button
          type="button"
          onClick={report.onSelect}
          className={`${LINK} ml-12 self-start`}
        >
          {report.label}
        </button>
      ) : null}
    </>
  );
}
