import { Suspense, type ReactNode } from "react";
import { cacheLife } from "next/cache";
import { headers } from "next/headers";
import { Flag } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { moderation, reviewReachOf } from "@/features/moderation";
import { reportedName } from "@/features/moderation/components/report-words";
import { calendarDate } from "@/lib/calendar";
import { formatDate, resolveLocale } from "@/lib/format";
import { getDictionary, getLocale } from "@/lib/i18n";
import { first, hrefWith } from "@/lib/search-params";
import { AdminPageHeader, AdminPageShell } from "../_components/admin-page";
import { StatusSwitch } from "../_components/status-switch";
import { readActiveScope, type AdminSearchParams } from "../active-scope";
import { ADMIN_LIFE } from "../admin-viewer";
import { ReportAlerts } from "./_components/report-alerts";
import {
  ReportAlertsSkeleton,
  ReportRowsSkeleton,
  ReportsHeaderSkeleton,
} from "./_components/reports-skeleton";
import { ReportsTable, type ReportListRow } from "./_components/reports-table";

type PageProps = { searchParams: Promise<AdminSearchParams> };

const FILTERS = ["open", "decided"] as const;

export default function ModerationPage({ searchParams }: PageProps) {
  return (
    <AdminPageShell>
      <Suspense fallback={<ReportsHeaderSkeleton />}>
        <ReportsHeader>
          <ReportAlerts />
        </ReportsHeader>
      </Suspense>
      <Suspense fallback={<ReportRowsSkeleton />}>
        <ReportList searchParams={searchParams} />
      </Suspense>
    </AdminPageShell>
  );
}

async function ReportsHeader({ children }: { children: ReactNode }) {
  "use cache: private";
  cacheLife(ADMIN_LIFE);

  const dict = await getDictionary();
  return (
    <AdminPageHeader title={dict.admin.moderation.title}>
      <Suspense fallback={<ReportAlertsSkeleton />}>{children}</Suspense>
    </AdminPageHeader>
  );
}

async function ReportList({ searchParams }: PageProps) {
  const [
    { session, scope, active, chapters, chapterIds },
    params,
    dict,
    language,
    head,
  ] = await Promise.all([
    readActiveScope(searchParams, "moderation"),
    searchParams,
    getDictionary(),
    getLocale(),
    headers(),
  ]);
  const filter = first(params.status) === "decided" ? "decided" : "open";
  const reports = await moderation.listReports(
    reviewReachOf(session.user.id, scope),
    {
      open: filter === "open",
      chapterIds: active.kind === "all" ? null : chapterIds,
    },
  );

  const strings = dict.admin.moderation;
  const notation = resolveLocale(head.get("accept-language"));

  const rows: ReportListRow[] = reports.map((report) => ({
    id: report.id,
    href: hrefWith(`/admin/moderation/${report.id}`, params, { status: null }),
    about: reportedName(report, strings.someone),
    kind: strings.kinds[report.kind],
    reason: dict.moderation.reasons[report.reason],
    chapterName: report.chapter?.name ?? "",
    reported: formatDate(
      calendarDate(report.createdAt, report.chapter?.timeZone ?? "UTC"),
      notation,
    ),
    reportedIso: report.createdAt.toISOString(),
    status: report.status,
  }));

  return (
    <section className="flex flex-col gap-3">
      <StatusSwitch
        value={filter}
        label={strings.filter.label}
        options={FILTERS.map((value) => ({
          value,
          label: strings.filter[value],
          href: hrefWith("/admin/moderation", params, {
            status: value === "open" ? null : value,
          }),
        }))}
      />
      {rows.length ? (
        <ReportsTable
          rows={rows}
          showChapter={chapters.length > 1}
          strings={strings}
          table={dict.admin.table}
          locale={language}
        />
      ) : (
        <EmptyState icon={Flag}>{strings.empty[filter]}</EmptyState>
      )}
    </section>
  );
}
