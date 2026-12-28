"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { formatMessage } from "@/lib/i18n/format";
import { haptics } from "@/lib/native/haptics";
import { blockPersonAction } from "../actions";
import type { BlockStrings, Person } from "./use-unblock";

export function BlockDialog({
  person,
  open,
  onClose,
  strings,
  language,
}: {
  person: Person;
  open: boolean;
  onClose: () => void;
  strings: BlockStrings;
  language: string;
}) {
  const [pending, startTransition] = useTransition();
  const say = (template: string) =>
    formatMessage(template, { name: person.name }, language);

  const block = () =>
    startTransition(async () => {
      const result = await blockPersonAction({ userId: person.id });
      if (!result.ok) {
        haptics.error();
        toast.error(strings.failed);
        return;
      }
      haptics.success();
      toast.success(say(strings.blocked));
      onClose();
    });

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
    >
      <AlertDialogContent aria-busy={pending}>
        <AlertDialogHeader>
          <AlertDialogTitle>{say(strings.title)}</AlertDialogTitle>
          <AlertDialogDescription className="text-ink-soft">
            {say(strings.body)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel
            disabled={pending}
            className="min-h-11 border-line"
          >
            {strings.cancel}
          </AlertDialogCancel>
          <Button
            variant="brand"
            disabled={pending}
            onClick={block}
            className="min-h-11"
          >
            {strings.confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
