"use server";

import type { ReactNode } from "react";
import { z } from "zod";
import { embedId } from "@/features/embeds/schemas";
import { actionFailure } from "@/lib/domain-error";
import { getPublicEmbed } from "@/use-cases/public-embed";
import { eventItems } from "./_components/event-items";
import { loadFeed, mayPage, maySearch } from "./_lib/feed";
import { parseQuery } from "./_lib/query";
import { embedWords } from "./_lib/words";

const moreInput = z.object({
  embedId,
  search: z.string().max(600),
  cursor: z
    .string()
    .max(100)
    .regex(/^\d{1,15}\.[A-Za-z0-9_-]{1,64}$/),
});

export type MoreEvents =
  { ok: true; items: ReactNode; nextCursor: string | null } | { ok: false };

export async function loadMoreEventsAction(
  input: z.input<typeof moreInput>,
): Promise<MoreEvents> {
  const parsed = moreInput.safeParse(input);
  if (!parsed.success) return { ok: false };
  if (!(await mayPage())) return { ok: false };

  try {
    const query = parseQuery(new URLSearchParams(parsed.data.search));
    if (!(await maySearch(query))) return { ok: false };
    const embed = await getPublicEmbed(parsed.data.embedId);
    if (!embed) return { ok: false };
    const [page, words] = await Promise.all([
      loadFeed(embed, query, parsed.data.cursor),
      embedWords(embed.locale),
    ]);
    if (!page) return { ok: false };
    return {
      ok: true,
      items: eventItems({ embed, query, words, events: page.events }),
      nextCursor: page.nextCursor,
    };
  } catch (error) {
    actionFailure(error, {});
    return { ok: false };
  }
}
