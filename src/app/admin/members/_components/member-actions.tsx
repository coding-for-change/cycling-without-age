"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, ShieldMinus, UserMinus } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { formatMessage } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locales";
import { changeMemberRoleAction } from "../actions";
import {
  PROPERTY_BUTTON,
  PROPERTY_BUTTON_DANGER,
} from "../../_components/properties";
import { notify, type NotifyLabels } from "@/components/action-feedback";

type Change = "promote" | "demote" | "remove";

export type MemberActionLabels = {
  promote: string;
  demote: string;
  remove: string;
  promoteTitle: string;
  promoteBody: string;
  demoteTitle: string;
  demoteBody: string;
  removeTitle: string;
  removeBody: string;
  removeRides: string;
  removeRidesMore: string;
  promoted: string;
  demoted: string;
  removed: string;
  errors: NotifyLabels["errors"];
};

export type MemberActionTarget = {
  userId: string;
  chapterId: string;
  name: string;
  isAdmin: boolean;
  isSelf: boolean;
  upcomingRides: string[];
};

const RIDES_SHOWN = 5;

type TextKey = Exclude<keyof MemberActionLabels, "errors">;

const COPY: Record<Change, { title: TextKey; body: TextKey; done: TextKey }> = {
  promote: { title: "promoteTitle", body: "promoteBody", done: "promoted" },
  demote: { title: "demoteTitle", body: "demoteBody", done: "demoted" },
  remove: { title: "removeTitle", body: "removeBody", done: "removed" },
};

export function MemberActions({
  target,
  labels,
  cancel,
  locale,
  removedHref,
}: {
  target: MemberActionTarget;
  labels: MemberActionLabels;
  cancel: string;
  locale: Locale;
  removedHref: string;
}) {
  const router = useRouter();
  const [change, setChange] = useState<Change | null>(null);
  const [pending, startTransition] = useTransition();

  const copy = change ? COPY[change] : null;
  const named = (key: TextKey) =>
    formatMessage(labels[key], { name: target.name }, locale);

  const lostRides = change === "remove" ? target.upcomingRides : [];
  const hiddenRides = lostRides.length - RIDES_SHOWN;

  const canToggleAdmin = !(target.isSelf && target.isAdmin);
  const canRemove = !target.isSelf;
  if (!canToggleAdmin && !canRemove) return null;

  const confirm = () => {
    if (!change) return;
    const done = COPY[change].done;
    startTransition(async () => {
      const result = await changeMemberRoleAction({
        userId: target.userId,
        chapterId: target.chapterId,
        change,
      });
      notify(result, { done: named(done), errors: labels.errors });
      if (!result.ok) return;
      setChange(null);
      if (change === "remove") router.push(removedHref);
    });
  };

  return (
    <>
      <div className="grid gap-1.25">
        {canToggleAdmin ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setChange(target.isAdmin ? "demote" : "promote")}
            className={PROPERTY_BUTTON}
          >
            {target.isAdmin ? (
              <ShieldMinus aria-hidden />
            ) : (
              <ShieldCheck aria-hidden />
            )}
            {target.isAdmin ? labels.demote : labels.promote}
          </Button>
        ) : null}
        {canRemove ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setChange("remove")}
            className={PROPERTY_BUTTON_DANGER}
          >
            <UserMinus aria-hidden />
            {labels.remove}
          </Button>
        ) : null}
      </div>

      <AlertDialog
        open={change !== null}
        onOpenChange={(open) => {
          if (!open && !pending) setChange(null);
        }}
      >
        {copy ? (
          <AlertDialogContent aria-busy={pending}>
            <AlertDialogHeader>
              <AlertDialogTitle>{named(copy.title)}</AlertDialogTitle>
              <AlertDialogDescription className="text-ink-soft">
                {named(copy.body)}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {lostRides.length > 0 ? (
              <div className="grid gap-2 text-2sm">
                <p className="font-medium">
                  {formatMessage(
                    labels.removeRides,
                    { count: lostRides.length },
                    locale,
                  )}
                </p>
                <ul className="grid gap-1 text-ink-soft">
                  {lostRides.slice(0, RIDES_SHOWN).map((ride, index) => (
                    <li key={index}>{ride}</li>
                  ))}
                  {hiddenRides > 0 ? (
                    <li>
                      {formatMessage(
                        labels.removeRidesMore,
                        { count: hiddenRides },
                        locale,
                      )}
                    </li>
                  ) : null}
                </ul>
              </div>
            ) : null}
            <AlertDialogFooter>
              <AlertDialogCancel
                disabled={pending}
                className="min-h-11 border-line"
              >
                {cancel}
              </AlertDialogCancel>
              <AlertDialogAction
                disabled={pending}
                onClick={(event) => {
                  event.preventDefault();
                  confirm();
                }}
                variant={change === "remove" ? "brand" : "default"}
                className="min-h-11"
              >
                {change === "remove"
                  ? labels.remove
                  : target.isAdmin
                    ? labels.demote
                    : labels.promote}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        ) : null}
      </AlertDialog>
    </>
  );
}
