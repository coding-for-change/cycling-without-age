"use client";

import { useTransition } from "react";
import { notify, type NotifyLabels } from "@/components/action-feedback";
import { Button } from "@/components/ui/button";
import {
  reinstateAccountAction,
  suspendAccountAction,
} from "@/features/moderation/actions";
import { NoteDrawer, type NoteDrawerLabels } from "./note-drawer";

export function SuspendButton({
  userId,
  labels,
  errors,
}: {
  userId: string;
  labels: NoteDrawerLabels;
  errors: NotifyLabels["errors"];
}) {
  return (
    <NoteDrawer
      param="suspend"
      value={userId}
      destructive
      labels={labels}
      errors={errors}
      onSubmit={(note) => suspendAccountAction({ userId, note })}
    />
  );
}

export function ReinstateButton({
  userId,
  labels,
}: {
  userId: string;
  labels: NotifyLabels & { open: string };
}) {
  const [pending, startTransition] = useTransition();

  const reinstate = () =>
    startTransition(async () => {
      notify(await reinstateAccountAction({ userId }), labels);
    });

  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      onClick={reinstate}
      className="w-full"
    >
      {labels.open}
    </Button>
  );
}
