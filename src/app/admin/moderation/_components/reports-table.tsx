"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import {
  DataTable,
  stopRowClick,
  type DataTableStrings,
} from "@/components/ui/data-table";
import type { ReportStatus } from "@/features/moderation/schemas";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/locales";
import { cn } from "@/lib/utils";
import { mutedColumn } from "../../_components/table-columns";

export type ReportListRow = {
  id: string;
  href: string;
  about: string;
  kind: string;
  reason: string;
  chapterName: string;
  reported: string;
  reportedIso: string;
  status: ReportStatus;
};

const TONE: Record<ReportStatus, string> = {
  open: "bg-mint text-ink",
  kept: "bg-canvas-deep text-ink-soft",
  removed: "bg-mint-tint text-ink",
};

export function ReportsTable({
  rows,
  showChapter,
  strings,
  table,
  locale,
}: {
  rows: ReportListRow[];
  showChapter: boolean;
  strings: Dictionary["admin"]["moderation"];
  table: DataTableStrings;
  locale: Locale;
}) {
  const { columns: labels } = strings;

  const columns: ColumnDef<ReportListRow, unknown>[] = [
    {
      id: "about",
      accessorFn: (row) => row.about,
      enableHiding: false,
      enableSorting: true,
      meta: {
        label: labels.about,
        searchValue: (row) => `${row.about} ${row.reason} ${row.chapterName}`,
        mobile: { title: (row) => row.about },
      },
      cell: ({ row }) => (
        <Link
          href={row.original.href}
          onClick={stopRowClick}
          className="grid hover:underline"
        >
          <span className="font-medium">{row.original.about}</span>
          <span className="text-xs text-ink-soft">{row.original.kind}</span>
        </Link>
      ),
    },
    mutedColumn<ReportListRow>("reason", labels.reason, (row) => row.reason, {
      sortable: true,
      mobile: "subtitle",
    }),
    ...(showChapter
      ? [
          mutedColumn<ReportListRow>(
            "chapter",
            labels.chapter,
            (row) => row.chapterName,
            { sortable: true },
          ),
        ]
      : []),
    mutedColumn<ReportListRow>(
      "reported",
      labels.reported,
      (row) => row.reported,
      { isoOf: (row) => row.reportedIso },
    ),
    {
      id: "status",
      accessorFn: (row) => row.status,
      meta: { label: labels.status, mobile: "trailing" },
      cell: ({ row }) => (
        <Badge className={cn("font-normal", TONE[row.original.status])}>
          {strings.statuses[row.original.status]}
        </Badge>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={rows}
      strings={table}
      locale={locale}
      rowHref={(row) => row.href}
      getRowId={(row) => row.id}
    />
  );
}
