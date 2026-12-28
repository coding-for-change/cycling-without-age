"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import {
  notify,
  type ActionResult,
  type NotifyLabels,
} from "@/components/action-feedback";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { REPORT_NOTE_MAX } from "@/features/moderation/schemas";
import { cn } from "@/lib/utils";
import { AdminDrawer, submitOnCmdEnter } from "./admin-drawer";
import { useDrawerParam } from "./use-drawer-param";

export type NoteDrawerLabels = {
  open: string;
  title: string;
  body: string;
  note: string;
  submit: string;
  done: string;
};

/**
 * A button that opens a drawer with an optional note, then acts. `param` keeps
 * the open drawer in the address, `param=value`.
 */
export function NoteDrawer({
  param,
  value,
  destructive = false,
  labels,
  errors,
  onSubmit,
}: {
  param: string;
  value: string;
  destructive?: boolean;
  labels: NoteDrawerLabels;
  errors: NotifyLabels["errors"];
  onSubmit: (note: string) => Promise<ActionResult>;
}) {
  const id = useId();
  const { go } = useDrawerParam();
  const open = useSearchParams().get(param) === value;
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();

  const close = () => {
    setNote("");
    go((params) => params.delete(param));
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    startTransition(async () => {
      const result = await onSubmit(note);
      notify(result, { done: labels.done, errors });
      if (result.ok) close();
    });
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => go((params) => params.set(param, value))}
        className={cn(
          "w-full",
          destructive && "text-red-ink hover:bg-red-tint hover:text-red-ink",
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
