"use client";

import { useState } from "react";
import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SubjectRef } from "@/features/person-profiles/schemas";
import { formatMessage } from "@/lib/i18n/format";
import { ReportDrawer, type ReportStrings } from "./report-drawer";

export function ReportPerson({
  subject,
  name,
  strings,
  language,
}: {
  subject: SubjectRef;
  name: string;
  strings: ReportStrings;
  language: string;
}) {
  const [open, setOpen] = useState(false);
  const label = formatMessage(strings.report.open, { name }, language);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        onClick={() => setOpen(true)}
        className="min-h-11 text-2sm font-normal text-ink-soft hover:text-ink"
      >
        <Flag aria-hidden />
        {label}
      </Button>
      <ReportDrawer
        open={open}
        onOpenChange={setOpen}
        reportable={{ target: { kind: "person", subject }, title: label }}
        strings={strings}
      />
    </>
  );
}
