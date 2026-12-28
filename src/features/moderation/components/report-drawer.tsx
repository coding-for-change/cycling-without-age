"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { notify } from "@/components/action-feedback";
import { AppDrawer, submitOnCmdEnter } from "@/components/app-drawer";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import type { Dictionary } from "@/lib/i18n";
import { reportContentAction } from "../actions";
import {
  REPORT_NOTE_MAX,
  REPORT_REASONS,
  type ReportReason,
  type ReportTarget,
} from "../schemas";

export type ReportStrings = Dictionary["moderation"];

export type Reportable = {
  target: ReportTarget;
  title: string;
  quote?: string;
};

/**
 * Nothing is sent by opening this: a reason has to be picked and the report
 * sent with its own button, so a mistap on "Report" costs nobody anything.
 */
export function ReportDrawer({
  open,
  onOpenChange,
  reportable,
  strings,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reportable: Reportable;
  strings: ReportStrings;
}) {
  const id = useId();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();
  const copy = strings.report;

  const close = () => {
    setReason(null);
    setNote("");
    onOpenChange(false);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reason || pending) return;
    startTransition(async () => {
      const result = await reportContentAction({
        target: reportable.target,
        reason,
        note,
      });
      notify(result, { done: copy.done, errors: copy.errors });
      if (result.ok || result.error === "alreadyReported") close();
    });
  };

  return (
    <AppDrawer
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) close();
      }}
      dismissible={!pending}
      title={reportable.title}
      description={copy.body}
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            onClick={close}
            disabled={pending}
            className="min-h-11"
          >
            {copy.cancel}
          </Button>
          <Button
            type="submit"
            form={`${id}-form`}
            variant="brand"
            disabled={!reason || pending}
            className="min-h-11"
          >
            {copy.submit}
          </Button>
        </>
      }
    >
      <form
        id={`${id}-form`}
        onSubmit={submit}
        onKeyDown={submitOnCmdEnter}
        aria-busy={pending}
        className="grid gap-6"
      >
        {reportable.quote ? (
          <blockquote className="line-clamp-3 rounded-xl bg-canvas-deep px-3 py-2 text-sm break-words text-ink-soft">
            {reportable.quote}
          </blockquote>
        ) : null}

        <div className="grid gap-1">
          <h3
            id={`${id}-reason`}
            className="text-2sm font-medium"
          >
            {copy.reason}
          </h3>
          <RadioGroup
            value={reason ?? ""}
            onValueChange={(next) => setReason(next as ReportReason)}
            aria-labelledby={`${id}-reason`}
            className="gap-0"
          >
            {REPORT_REASONS.map((value) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
              >
                <RadioGroupItem value={value} />
                {strings.reasons[value]}
              </label>
            ))}
          </RadioGroup>
          {reason === "safety" ? (
            <p
              role="status"
              className="rounded-xl bg-red-tint px-3 py-2 text-2sm text-ink"
            >
              {copy.emergency}
            </p>
          ) : null}
        </div>

        <Field>
          <FieldLabel htmlFor={`${id}-note`}>{copy.note}</FieldLabel>
          <Textarea
            id={`${id}-note`}
            rows={3}
            maxLength={REPORT_NOTE_MAX}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className="border-line"
          />
        </Field>
      </form>
    </AppDrawer>
  );
}
