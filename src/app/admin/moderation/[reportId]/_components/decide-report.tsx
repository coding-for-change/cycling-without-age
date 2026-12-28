"use client";

import type { NotifyLabels } from "@/components/action-feedback";
import { reviewReportAction } from "@/features/moderation/actions";
import type { ReportOutcome } from "@/features/moderation/schemas";
import {
  NoteDrawer,
  type NoteDrawerLabels,
} from "../../../_components/note-drawer";

export function DecideReport({
  reportId,
  outcome,
  labels,
  errors,
}: {
  reportId: string;
  outcome: ReportOutcome;
  labels: NoteDrawerLabels;
  errors: NotifyLabels["errors"];
}) {
  return (
    <NoteDrawer
      param="decide"
      value={outcome}
      destructive={outcome === "removed"}
      labels={labels}
      errors={errors}
      onSubmit={(note) => reviewReportAction({ reportId, outcome, note })}
    />
  );
}
