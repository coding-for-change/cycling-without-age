"use client";

import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { UserPlus } from "lucide-react";
import { notify, type NotifyLabels } from "@/components/action-feedback";
import { AppDrawer, submitOnCmdEnter } from "@/components/app-drawer";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useDrawerParam } from "@/hooks/use-drawer-param";
import { formatMessage } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locales";
import { addWalkUpAction } from "../actions";
import { GUEST_NAME_MAX } from "../schemas";

const PARAM = "walkup";

export type WalkUpLabels = {
  open: string;
  hint: string;
  title: string;
  body: string;
  firstName: string;
  lastName: string;
  submit: string;
  submitting: string;
  added: string;
  errors: NotifyLabels["errors"];
};

/** Lifecycle 6B: someone turned up without a booking, and rides anyway. */
export function WalkUpDrawer({
  rideId,
  language,
  labels,
  trigger = "button",
}: {
  rideId: string;
  language: Locale;
  labels: WalkUpLabels;
  trigger?: "row" | "button";
}) {
  const searchParams = useSearchParams();
  const { go, withParam } = useDrawerParam();
  const open = searchParams.get(PARAM) === "1";
  const close = () => go((params) => params.delete(PARAM));

  return (
    <>
      {trigger === "row" ? (
        <Link
          href={withParam(PARAM, "1")}
          replace
          scroll={false}
          className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-mint-tint focus-visible:bg-mint-tint focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset active:bg-mint-tint motion-reduce:transition-none"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-mint text-ink">
            <UserPlus
              aria-hidden
              className="size-5"
            />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-medium">{labels.open}</span>
            <span className="text-2sm text-ink-soft">{labels.hint}</span>
          </span>
        </Link>
      ) : (
        <Button
          asChild
          variant="outline"
          className="h-8 w-fit rounded-md border-line text-2sm"
        >
          <Link
            href={withParam(PARAM, "1")}
            replace
            scroll={false}
          >
            <UserPlus aria-hidden />
            {labels.open}
          </Link>
        </Button>
      )}
      <AppDrawer
        open={open}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        title={labels.title}
        description={labels.body}
      >
        {open ? (
          <WalkUpForm
            rideId={rideId}
            language={language}
            labels={labels}
            onDone={close}
          />
        ) : null}
      </AppDrawer>
    </>
  );
}

function WalkUpForm({
  rideId,
  language,
  labels,
  onDone,
}: {
  rideId: string;
  language: Locale;
  labels: WalkUpLabels;
  onDone: () => void;
}) {
  const ids = { first: useId(), last: useId() };
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [pending, setPending] = useState(false);
  const ready = firstName.trim().length > 0;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !ready) return;
    setPending(true);
    const result = await addWalkUpAction({ rideId, firstName, lastName });
    setPending(false);
    notify(result, {
      done: formatMessage(
        labels.added,
        { name: [firstName.trim(), lastName.trim()].filter(Boolean).join(" ") },
        language,
      ),
      errors: labels.errors,
    });
    if (result.ok) onDone();
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={submitOnCmdEnter}
      className="flex flex-col gap-5"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor={ids.first}>{labels.firstName}</FieldLabel>
          <Input
            id={ids.first}
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            maxLength={GUEST_NAME_MAX}
            autoComplete="off"
            autoCapitalize="words"
            required
            autoFocus
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={ids.last}>{labels.lastName}</FieldLabel>
          <Input
            id={ids.last}
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            maxLength={GUEST_NAME_MAX}
            autoComplete="off"
            autoCapitalize="words"
          />
        </Field>
      </div>
      <Button
        type="submit"
        disabled={pending || !ready}
        className="min-h-11 rounded-full bg-mint-deep text-white hover:bg-mint-deep/90"
      >
        {pending ? labels.submitting : labels.submit}
      </Button>
    </form>
  );
}
