import { Globe } from "lucide-react";
import { EMBED_OTHER_HOST, type EmbedUsage } from "@/features/embeds";
import { formatDate, formatNumber, type Locale } from "@/lib/format";
import type { Dictionary } from "@/lib/i18n";
import { formatMessage } from "@/lib/i18n/format";
import {
  DetailEmpty,
  DetailList,
  DetailListRow,
  DetailSection,
} from "../../../_components/detail-page";
import { Sparkline } from "../../../_components/sparkline";

const HOSTS_SHOWN = 20;

export function EmbedUsagePanel({
  usage,
  labels,
  notation,
  words,
}: {
  usage: EmbedUsage;
  labels: Dictionary["admin"]["embeds"]["detail"]["usage"];
  notation: Locale;
  words: string;
}) {
  return (
    <DetailSection
      title={labels.title}
      description={labels.body}
    >
      {usage.total === 0 ? (
        <DetailEmpty>{labels.empty}</DetailEmpty>
      ) : (
        <>
          <div className="flex items-end gap-5">
            <p className="font-display text-2xl leading-none font-bold tabular-nums">
              {formatMessage(labels.views, { count: usage.total }, words)}
            </p>
            <Sparkline
              values={usage.days.map((day) => day.views)}
              emphasis
            />
          </div>
          <DetailList>
            {usage.hosts.slice(0, HOSTS_SHOWN).map((row) => (
              <DetailListRow key={row.host}>
                <Globe
                  aria-hidden
                  className="size-4 shrink-0 text-ink-soft"
                />
                <span className="min-w-0 flex-1 truncate">
                  {row.host === EMBED_OTHER_HOST ? labels.other : row.host}
                </span>
                <span className="hidden text-ink-soft sm:inline">
                  {formatMessage(
                    labels.lastSeen,
                    { date: formatDate(row.lastSeen, notation) },
                    words,
                  )}
                </span>
                <span
                  className="tabular-nums"
                  title={formatMessage(
                    labels.views,
                    { count: row.views },
                    words,
                  )}
                >
                  {formatNumber(row.views, notation)}
                </span>
              </DetailListRow>
            ))}
          </DetailList>
        </>
      )}
    </DetailSection>
  );
}
