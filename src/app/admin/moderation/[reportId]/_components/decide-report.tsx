"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { notify, type NotifyLabels } from "@/components/action-feedback";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { reviewReportAction } from "@/features/moderation/actions";
import {
  REPORT_NOTE_MAX,
  type ReportOutcome,
} from "@/features/moderation/schemas";
import { cn } from "@/lib/utils";
import {
  AdminDrawer,
  submitOnCmdEnter,
} from "../../../_components/admin-drawer";
import { useDrawerParam } from "../../../_components/use-drawer-param";

const PARAM = "decide";

export type DecideLabels = {
  open: string;
  title: string;
  body: string;
  note: string;
  submit: string;
  done: string;
};

export function DecideReport({
  reportId,
  outcome,
  labels,
  errors,
}: {
  reportId: string;
  outcome: ReportOutcome;
  labels: DecideLabels;
  errors: NotifyLabels["errors"];
}) {
  const id = useId();
  const { go } = useDrawerParam();
  const open = useSearchParams().get(PARAM) === outcome;
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();
  const removes = outcome === "removed";

  const close = () => {
    setNote("");
    go((params) => params.delete(PARAM));
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    startTransition(async () => {
      const result = await reviewReportAction({ reportId, outcome, note });
      notify(result, { done: labels.done, errors });
      if (result.ok) close();
    });
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => go((params) => params.set(PARAM, outcome))}
        className={cn(
          "w-full",
          removes && "text-red-ink hover:bg-red-tint hover:text-red-ink",
        )}
      >
        {labels.open}
      </Button>
      <AdminDrawer
        open={open}
        onOpenChange={(next) => {
          if (!next && !pending) close();
        }}
        dismissible={!pending}
        title={labels.title}
        description={labels.body}
        footer={
          <Button
            type="submit"
            form={`${id}-form`}
            variant="brand"
            disabled={pending}
            className="min-h-11"
          >
            {labels.submit}
          </Button>
        }
      >
        <form
          id={`${id}-form`}
          onSubmit={submit}
          onKeyDown={submitOnCmdEnter}
          aria-busy={pending}
        >
          <Field>
            <FieldLabel htmlFor={`${id}-note`}>{labels.note}</FieldLabel>
            <Textarea
              id={`${id}-note`}
              rows={4}
              maxLength={REPORT_NOTE_MAX}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="border-line"
            />
          </Field>
        </form>
      </AdminDrawer>
    </>
  );
}
