import type { PublicEmbed, PublicEmbedEvent } from "@/use-cases/public-embed";
import { present } from "../_lib/present";
import { rideHref, type EmbedQuery } from "../_lib/query";
import type { EmbedWords } from "../_lib/words";
import { EventRow, EventTile } from "./event-card";

export function eventItems({
  embed,
  query,
  words,
  events,
}: {
  embed: PublicEmbed;
  query: EmbedQuery;
  words: EmbedWords;
  events: PublicEmbedEvent[];
}) {
  const Item = (query.view ?? embed.layout) === "cards" ? EventTile : EventRow;
  return events.map((event) => (
    <li
      key={event.id}
      className="min-w-0"
    >
      <Item
        view={present(event, words, embed.spansTimeZones)}
        href={rideHref(embed.id, event.id, query)}
        strings={words.dict.embed.card}
        showChapter={embed.scope === "country"}
      />
    </li>
  ));
}
