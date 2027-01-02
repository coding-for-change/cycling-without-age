"use client";

import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { captureFeedback } from "@sentry/nextjs";
import { AppDrawer, submitOnCmdEnter } from "@/components/app-drawer";
import { ReasonButton } from "@/components/reason-button";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { haptics } from "@/lib/native/haptics";
import {
  REPORT_MAX_LENGTH,
  REPORT_MIN_LENGTH,
  type ReportProblemStrings,
} from "./strings";

export function ReportProblemDrawer({
  open,
  onOpenChange,
  strings,
  associatedEventId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  strings: ReportProblemStrings;
  associatedEventId?: string;
}) {
  const fieldId = useId();
  const hintId = useId();
  const [message, setMessage] = useState("");
  const tooShort = message.trim().length < REPORT_MIN_LENGTH;

  const close = () => {
    setMessage("");
    onOpenChange(false);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = message.trim();

    if (text.length < REPORT_MIN_LENGTH) {
      haptics.error();
      toast.error(strings.tooShort);
      return;
    }

    try {
      captureFeedback(
        {
          message: text,
          ...(associatedEventId ? { associatedEventId } : {}),
        },
        { includeReplay: true },
      );
    } catch {
      haptics.error();
      toast.error(strings.failed);
      return;
    }

    close();
    haptics.success();
    toast.success(strings.done);
  };

  return (
    <AppDrawer
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      title={strings.title}
      description={strings.description}
    >
      <form
        onSubmit={submit}
        onKeyDown={submitOnCmdEnter}
        className="flex flex-col gap-4"
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={fieldId}>{strings.title}</Label>
          <Textarea
            id={fieldId}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={REPORT_MAX_LENGTH}
            placeholder={strings.placeholder}
            aria-describedby={tooShort ? hintId : undefined}
            className="min-h-32"
            autoFocus
          />
          <div className="flex items-start justify-between gap-3 text-2sm text-ink-soft">
            {tooShort ? <p id={hintId}>{strings.tooShort}</p> : null}
            <p
              aria-live="polite"
              className="ml-auto shrink-0 tabular-nums"
            >
              {message.length}/{REPORT_MAX_LENGTH}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={close}
          >
            {strings.cancel}
          </Button>
          <ReasonButton
            type="submit"
            variant="brand"
            reason={tooShort ? strings.tooShort : null}
          >
            {strings.submit}
          </ReasonButton>
        </div>
      </form>
    </AppDrawer>
  );
}
