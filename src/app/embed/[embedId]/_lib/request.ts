import { cache } from "react";
import { notFound } from "next/navigation";
import { embedId as embedIdSchema } from "@/features/embeds/schemas";
import { first, type SearchParams } from "@/lib/search-params";
import { getPublicEmbed } from "@/use-cases/public-embed";
import { parseQuery } from "./query";

export const findEmbed = cache(async (id: string) => {
  const parsed = embedIdSchema.safeParse(id);
  return parsed.success ? getPublicEmbed(parsed.data) : null;
});

export async function requireEmbed(id: string) {
  const embed = await findEmbed(id);
  if (!embed) notFound();
  return embed;
}

export function readQuery(params: SearchParams) {
  const flat = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const single = first(value);
    if (single !== undefined) flat.set(key, single);
  }
  return { query: parseQuery(flat), cursor: flat.get("cursor") };
}
