"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { isPlainClick } from "@/lib/plain-click";
import { cn } from "@/lib/utils";
import { loadMoreEventsAction } from "../actions";

export function EventFeed({
  embedId,
  search,
  cards,
  cursor,
  labels,
  children,
}: {
  embedId: string;
  search: string;
  cards: boolean;
  cursor: string | null;
  labels: { more: string; loading: string; failed: string };
  children: ReactNode;
}) {
  const [pages, setPages] = useState<ReactNode[]>([]);
  const [next, setNext] = useState(cursor);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const loadMore = () =>
    startTransition(async () => {
      if (!next) return;
      const result = await loadMoreEventsAction({
        embedId,
        search,
        cursor: next,
      }).catch(() => ({ ok: false }) as const);
      startTransition(() => {
        setFailed(!result.ok);
        if (!result.ok) return;
        setPages((shown) => [...shown, result.items]);
        setNext(result.nextCursor);
      });
    });

  const fallback = new URLSearchParams(search);
  if (next) fallback.set("cursor", next);

  return (
    <>
      <ul
        className={cn(
          "grid gap-3",
          cards && "@min-[32rem]:grid-cols-2 @min-[52rem]:grid-cols-3",
        )}
      >
        {children}
        {pages}
      </ul>
      {next ? (
        <Button
          asChild
          variant="outline"
          className="h-11 self-center px-5"
        >
          <a
            href={`/embed/${embedId}?${fallback}`}
            aria-disabled={pending}
            onClick={(event) => {
              if (!isPlainClick(event)) return;
              event.preventDefault();
              if (!pending) loadMore();
            }}
          >
            {pending ? labels.loading : labels.more}
          </a>
        </Button>
      ) : null}
      <p
        role="status"
        className="text-center text-sm text-ink-soft empty:hidden"
      >
        {failed ? labels.failed : null}
      </p>
    </>
  );
}
