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
import { haptics } from "@/lib/native/haptics";
import { deleteMessageAction } from "../actions";
import { upsertMessage } from "./chat-store";
import type { ChatStrings } from "./strings";

export function DeleteMessageDialog({
  messageId,
  onClose,
  strings,
}: {
  messageId: string | null;
  onClose: () => void;
  strings: ChatStrings;
}) {
  const [pending, startTransition] = useTransition();
  const copy = strings.message;

  const remove = () => {
    if (!messageId) return;
    startTransition(async () => {
      const result = await deleteMessageAction({ messageId });
      if (!result.ok) {
        haptics.error();
        toast.error(strings.errors.generic);
        return;
      }
      haptics.success();
      upsertMessage(result.message);
      onClose();
    });
  };

  return (
    <AlertDialog
      open={messageId !== null}
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <AlertDialogContent aria-busy={pending}>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.deleteTitle}</AlertDialogTitle>
          <AlertDialogDescription className="text-ink-soft">
            {copy.deleteBody}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel
            disabled={pending}
            className="min-h-11 border-line"
          >
            {strings.info.cancel}
          </AlertDialogCancel>
          <Button
            variant="brand"
            disabled={pending}
            onClick={remove}
            className="min-h-11"
          >
            {copy.deleteConfirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
