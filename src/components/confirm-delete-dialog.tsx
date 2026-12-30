"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import type { ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatMessage } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locales";
import { confirmationWord, matchesConfirmationWord } from "./confirmation-word";
import {
  notify,
  type ActionResult,
  type NotifyLabels,
} from "@/components/action-feedback";

export type ConfirmDeleteLabels = {
  open: string;
  title: string;
  body: string;
  label: string;
  word: string;
  submit: string;
  done: string;
  consequences?: string;
  errors: NotifyLabels["errors"];
};

const DIALOG_ABOVE_KEYBOARD =
  "max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-var(--keyboard-inset,0px))] overflow-y-auto max-sm:top-[calc(1rem+env(safe-area-inset-top))] max-sm:translate-y-0";

export function ConfirmDeleteDialog<I>({
  name,
  consequences = [],
  labels,
  locale,
  cancel,
  action,
  input,
  onDone,
  redirectTo,
  variant = "button",
  blocked,
  trigger,
  stepBefore,
}: {
  name: string;
  consequences?: string[];
  labels: ConfirmDeleteLabels;
  locale: Locale;
  cancel: string;
  action: (input: I) => Promise<ActionResult>;
  input?: I;
  onDone?: () => void;
  redirectTo?: string;
  variant?: "button" | "icon";
  blocked?: string;
  trigger?: ReactNode;
  stepBefore?: (onContinue: () => void) => ReactNode;
}) {
  const router = useRouter();
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const word = confirmationWord(labels.word, name);
  const armed = matchesConfirmationWord(typed, word);
  const [labelBefore, labelAfter = ""] = labels.label.split("{word}");

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!armed) return;
    startTransition(async () => {
      const result = await action(input as I);
      notify(result, {
        done: formatMessage(labels.done, { name }, locale),
        errors: labels.errors,
      });
      if (!result.ok) return;
      setOpen(false);
      setTyped("");
      onDone?.();
      if (redirectTo) router.push(redirectTo);
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (next) return;
        setTyped("");
        setConfirming(false);
      }}
    >
      <DialogTrigger asChild>
        {trigger ??
          (variant === "icon" ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={Boolean(blocked)}
              aria-label={labels.open}
              title={blocked ?? labels.open}
              className="size-8 text-ink-soft hover:bg-red-tint hover:text-red-ink disabled:pointer-events-auto disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-ink-soft"
            >
              <Trash2 aria-hidden />
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled={Boolean(blocked)}
              title={blocked}
              className="h-9 justify-start border-line text-2sm text-red-ink hover:bg-red-tint hover:text-red-ink"
            >
              <Trash2 aria-hidden />
              {labels.open}
            </Button>
          ))}
      </DialogTrigger>
      <DialogContent className={DIALOG_ABOVE_KEYBOARD}>
        {stepBefore && !confirming ? (
          stepBefore(() => setConfirming(true))
        ) : (
          <form
            onSubmit={submit}
            aria-busy={pending}
            className="grid gap-4"
          >
            <DialogHeader>
              <DialogTitle>
                {formatMessage(labels.title, { name }, locale)}
              </DialogTitle>
              <DialogDescription className="text-ink-soft">
                {labels.body}
              </DialogDescription>
            </DialogHeader>
            {consequences.length > 0 ? (
              <div className="grid gap-2 rounded-md bg-red-tint p-3">
                {labels.consequences ? (
                  <p className="text-2sm font-medium text-red-ink">
                    {labels.consequences}
                  </p>
                ) : null}
                <ul className="grid gap-1 text-2sm text-ink">
                  {consequences.map((line) => (
                    <li
                      key={line}
                      className="flex items-start gap-2"
                    >
                      <span
                        aria-hidden
                        className="mt-2 size-1 shrink-0 rounded-full bg-red"
                      />
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <Field>
              <FieldLabel htmlFor={inputId}>
                <span>
                  {labelBefore}
                  <code className="rounded-sm bg-canvas-deeper px-1 font-mono text-ink">
                    {word}
                  </code>
                  {labelAfter}
                </span>
              </FieldLabel>
              <Input
                id={inputId}
                required
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder={word}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                className="h-11 border-line text-base"
              />
            </Field>
            <DialogFooter>
              {stepBefore ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  className="min-h-11 border-line"
                  onClick={() => setConfirming(false)}
                >
                  {cancel}
                </Button>
              ) : (
                <DialogClose asChild>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    className="min-h-11 border-line"
                  >
                    {cancel}
                  </Button>
                </DialogClose>
              )}
              <Button
                type="submit"
                disabled={pending || !armed}
                variant="brand"
                className="min-h-11"
              >
                {labels.submit}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
