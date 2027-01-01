"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { EmptyState } from "@/components/empty-state";
import { ICONS } from "@/components/icons";
import { DataTable, type DataTableStrings } from "@/components/ui/data-table";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/locales";
import { mutedColumn } from "../../_components/table-columns";
import {
  EmbedCreateDrawer,
  type EmbedOwnerOption,
  type EmbedPreset,
} from "./embed-create-drawer";

export type EmbedTableRow = {
  id: string;
  name: string;
  kind: string;
  owner: string;
  layout: string;
  language: string;
  views: number;
  viewsLabel: string;
  created: string;
  createdIso: string;
};

export function EmbedsTable({
  rows,
  countries,
  chapters,
  preset,
  scopeQuery,
  language,
  labels,
  table,
}: {
  rows: EmbedTableRow[];
  countries: EmbedOwnerOption[];
  chapters: EmbedOwnerOption[];
  preset: EmbedPreset | null;
  scopeQuery: string;
  language: Locale;
  labels: Dictionary["admin"]["embeds"];
  table: DataTableStrings;
}) {
  const { fields } = labels;
  const columns: ColumnDef<EmbedTableRow, unknown>[] = [
    {
      id: "name",
      accessorFn: (row) => row.name,
      enableHiding: false,
      enableSorting: true,
      meta: { label: fields.name, mobile: "title" },
      cell: ({ row }) => (
        <span className="font-medium">{row.original.name}</span>
      ),
    },
    mutedColumn<EmbedTableRow>("owner", fields.scope, (row) => row.owner, {
      sortable: true,
      mobile: "subtitle",
    }),
    mutedColumn<EmbedTableRow>("kind", fields.kind, (row) => row.kind, {
      filterFn: "equalsString",
    }),
    mutedColumn<EmbedTableRow>("layout", fields.layout, (row) => row.layout),
    mutedColumn<EmbedTableRow>(
      "language",
      fields.language,
      (row) => row.language,
    ),
    {
      id: "views",
      accessorFn: (row) => row.views,
      enableSorting: true,
      meta: { label: fields.views },
      cell: ({ row }) => (
        <span className="text-ink-soft tabular-nums">
          {row.original.viewsLabel}
        </span>
      ),
    },
    mutedColumn<EmbedTableRow>(
      "created",
      fields.created,
      (row) => row.created,
      {
        isoOf: (row) => row.createdIso,
      },
    ),
  ];

  return (
    <>
      {rows.length === 0 ? (
        <EmptyState
          icon={ICONS.embeds}
          title={labels.emptyTitle}
        >
          {labels.empty}
        </EmptyState>
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          strings={table}
          locale={language}
          filters={
            new Set(rows.map((row) => row.kind)).size > 1
              ? [
                  {
                    columnId: "kind",
                    label: fields.kind,
                    options: Object.values(labels.scopes).map((label) => ({
                      value: label,
                      label,
                    })),
                  },
                ]
              : []
          }
          getRowId={(row) => row.id}
          rowHref={(row) => `/admin/embeds/${row.id}${scopeQuery}`}
        />
      )}
      <EmbedCreateDrawer
        countries={countries}
        chapters={chapters}
        preset={preset}
        scopeQuery={scopeQuery}
        language={language}
        labels={labels}
      />
    </>
  );
}
