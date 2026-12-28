import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import {
  EMBED_OTHER_HOST,
  embedId as embedIdSchema,
  embeds,
} from "@/features/embeds";
import { deleteEmbedAction } from "@/features/embeds/actions";
import { activity } from "@/lib/activity";
import { APP_URL } from "@/lib/app-url";
import { resolveLocale } from "@/lib/format";
import { getDictionary, getLocale } from "@/lib/i18n";
import { formatMessage } from "@/lib/i18n/format";
import { hasLocale } from "@/lib/i18n/locales";
import { formatInstantDate } from "@/lib/instant-date";
import { ActivityFeed } from "../../../_components/activity-feed";
import { BackLink } from "../../../_components/detail-page";
import { historyShown } from "../../../_components/history-more";
import {
  HistorySection,
  historyTake,
} from "../../../_components/history-section";
import { readActiveScope, type AdminSearchParams } from "../../../active-scope";
import { chapterZones } from "../../../chapter-zones";
import { embedCode, embedPageUrl } from "./embed-code";
import { EmbedEditor } from "./embed-editor";
import { EmbedPreview } from "./embed-preview";
import { EmbedSnippet } from "./embed-snippet";
import { EmbedUsagePanel } from "./embed-usage";

const HOSTS_LISTED = 8;

export async function EmbedBody({
  params,
  searchParams,
}: {
  params: Promise<{ embedId: string }>;
  searchParams: Promise<AdminSearchParams>;
}) {
  const [{ session, scope, scopeQuery }, { embedId }, query] =
    await Promise.all([
      readActiveScope(searchParams, "embeds"),
      params,
      searchParams,
    ]);
  const parsedId = embedIdSchema.safeParse(embedId);
  if (!parsedId.success) notFound();
  const id = parsedId.data;

  const owner = await embeds.getEmbedOwner(id);
  const administers =
    owner?.scope === "country"
      ? scope.countries.some((country) => country.id === owner.countryId)
      : owner?.scope === "chapter" &&
        scope.chapters.some((chapter) => chapter.id === owner.chapterId);
  if (!administers) notFound();

  const shown = historyShown(query);
  const [embed, usage, events, zoneOf, dict, language, head] =
    await Promise.all([
      embeds.getEmbed(id),
      embeds.getUsage(id),
      activity.listForEmbed(id, historyTake(shown)),
      chapterZones(
        scope.chapters
          .filter((chapter) =>
            owner?.scope === "country"
              ? chapter.countryId === owner.countryId
              : chapter.id === owner?.chapterId,
          )
          .map((chapter) => chapter.id),
      ),
      getDictionary(),
      getLocale(),
      headers(),
    ]);
  if (!embed) notFound();

  const notation = resolveLocale(head.get("accept-language"));
  const strings = dict.admin.embeds;
  const { detail } = strings;
  const timeZone = zoneOf(embed.chapterId);
  const backHref = `/admin/embeds${scopeQuery}`;
  const hosts = usage.hosts.map(({ host }) =>
    host === EMBED_OTHER_HOST ? detail.usage.other : host,
  );
  const unlisted = hosts.length - HOSTS_LISTED;

  return (
    <>
      <BackLink
        href={backHref}
        label={detail.back}
      />
      <EmbedEditor
        id={embed.id}
        name={embed.name}
        scope={embed.scope}
        owner={embed.chapter?.name ?? embed.country?.name ?? ""}
        locale={embed.locale && hasLocale(embed.locale) ? embed.locale : null}
        layout={embed.layout}
        showPastPhotos={embed.showPastPhotos}
        createdBy={embed.createdBy?.name ?? null}
        created={formatInstantDate(embed.createdAt, notation, timeZone)}
        language={language}
        labels={strings}
        trash={
          <ConfirmDeleteDialog
            name={embed.name}
            consequences={[
              ...hosts.slice(0, HOSTS_LISTED),
              ...(unlisted > 0
                ? [
                    formatMessage(
                      detail.delete.more,
                      { count: unlisted },
                      language,
                    ),
                  ]
                : []),
            ]}
            labels={{ ...detail.delete, errors: strings.errors }}
            cancel={strings.cancel}
            locale={language}
            action={deleteEmbedAction}
            input={embed.id}
            redirectTo={backHref}
          />
        }
      >
        <EmbedPreview
          src={`/embed/${embed.id}?preview=1`}
          version={embed.updatedAt.toISOString()}
          title={formatMessage(
            detail.preview.frame,
            { name: embed.name },
            language,
          )}
          labels={detail.preview}
        />
        <EmbedSnippet
          code={embedCode(APP_URL, embed.id, embed.name)}
          pageUrl={embedPageUrl(APP_URL, embed.id)}
          labels={detail.code}
        />
        <EmbedUsagePanel
          usage={usage}
          labels={detail.usage}
          notation={notation}
          words={language}
        />
        <HistorySection
          title={detail.history}
          pathname={`/admin/embeds/${embed.id}`}
          query={query}
          shown={shown}
          total={events.length}
          showMoreLabel={dict.admin.history.showMore}
        >
          <ActivityFeed
            events={events.slice(0, shown)}
            viewerId={session.user.id}
            labels={dict.admin.history}
            empty={detail.historyEmpty}
            notation={notation}
            words={language}
            timeZone={timeZone}
          />
        </HistorySection>
      </EmbedEditor>
    </>
  );
}
