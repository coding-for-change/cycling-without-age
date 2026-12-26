import { Suspense } from "react";
import { cacheLife } from "next/cache";
import { headers } from "next/headers";
import { Skeleton } from "@/components/ui/skeleton";
import { embeds } from "@/features/embeds";
import { requireAdminScope } from "@/lib/auth-guards";
import { formatNumber, resolveLocale } from "@/lib/format";
import { getDictionary, getLocale } from "@/lib/i18n";
import { hasLocale, LOCALE_LABELS } from "@/lib/i18n/locales";
import { formatInstantDate } from "@/lib/instant-date";
import { AdminPageHeader, AdminPageShell } from "../_components/admin-page";
import { PageHeaderSkeleton } from "../_components/admin-skeletons";
import { readActiveScope, type AdminSearchParams } from "../active-scope";
import { ADMIN_LIFE, adminViewer } from "../admin-viewer";
import { chapterZones } from "../chapter-zones";
import { EmbedsActions } from "./_components/embeds-header";
import { EmbedRowsSkeleton, NEW_EMBED } from "./_components/embeds-skeleton";
import { EmbedsTable, type EmbedTableRow } from "./_components/embeds-table";

type PageProps = { searchParams: Promise<AdminSearchParams> };

export default function EmbedsPage({ searchParams }: PageProps) {
  return (
    <AdminPageShell>
      <Suspense fallback={<PageHeaderSkeleton actions={[NEW_EMBED]} />}>
        <EmbedsHeader />
      </Suspense>
      <Suspense fallback={<EmbedRowsSkeleton />}>
        <Embeds searchParams={searchParams} />
      </Suspense>
    </AdminPageShell>
  );
}

async function EmbedsHeader() {
  "use cache: private";
  cacheLife(ADMIN_LIFE);

  const [, viewer, dict] = await Promise.all([
    requireAdminScope(),
    adminViewer(),
    getDictionary(),
  ]);

  return (
    <AdminPageHeader title={dict.admin.pages.embeds.title}>
      <Suspense fallback={<Skeleton className={NEW_EMBED} />}>
        <EmbedsActions
          viewer={viewer}
          label={dict.admin.embeds.new}
        />
      </Suspense>
    </AdminPageHeader>
  );
}

async function Embeds({ searchParams }: PageProps) {
  const { scope, active, scopeQuery, chapters, chapterIds } =
    await readActiveScope(searchParams, "embeds");
  const countries = scope.countries.filter(
    (country) =>
      active.kind === "all" ||
      (active.kind === "country"
        ? country.id === active.country.id
        : chapters.some((chapter) => chapter.countryId === country.id)),
  );
  const countryIds = countries.map((country) => country.id);

  const [found, zoneOf, dict, language, head] = await Promise.all([
    embeds.listEmbeds({ countryIds, chapterIds }),
    chapterZones(chapterIds),
    getDictionary(),
    getLocale(),
    headers(),
  ]);
  const notation = resolveLocale(head.get("accept-language"));
  const strings = dict.admin.embeds;

  const rows: EmbedTableRow[] = found.map((embed) => ({
    id: embed.id,
    name: embed.name,
    kind: strings.scopes[embed.scope],
    owner: embed.chapter?.name ?? embed.country?.name ?? "",
    layout: strings.layouts[embed.layout],
    language:
      embed.locale && hasLocale(embed.locale)
        ? LOCALE_LABELS[embed.locale].name
        : strings.browserLanguage,
    views: embed.views,
    viewsLabel: formatNumber(embed.views, notation),
    created: formatInstantDate(
      embed.createdAt,
      notation,
      zoneOf(embed.chapterId),
    ),
    createdIso: embed.createdAt.toISOString(),
  }));

  return (
    <EmbedsTable
      rows={rows}
      countries={countries.map(({ id, name }) => ({ id, name }))}
      chapters={chapters.map(({ id, name }) => ({ id, name }))}
      preset={
        active.kind === "chapter"
          ? { scope: "chapter", id: active.chapter.id }
          : active.kind === "country"
            ? { scope: "country", id: active.country.id }
            : null
      }
      scopeQuery={scopeQuery}
      language={language}
      labels={strings}
      table={dict.admin.table}
    />
  );
}
