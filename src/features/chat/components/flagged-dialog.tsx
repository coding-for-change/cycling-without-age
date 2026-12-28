"use client";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { formatMessage } from "@/lib/i18n/format";
import type { ChatStrings } from "./strings";

/** Asks before a message with a flagged word goes out. Closing it means edit. */
export function FlaggedDialog({
  word,
  onEdit,
  onSendAnyway,
  strings,
  language,
}: {
  word: string;
  onEdit: () => void;
  onSendAnyway: () => void;
  strings: ChatStrings["flagged"];
  language: string;
}) {
  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!next) onEdit();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{strings.title}</AlertDialogTitle>
          <AlertDialogDescription className="text-ink-soft">
            {formatMessage(strings.body, { word }, language)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onSendAnyway}
            className="min-h-11 border-line"
          >
            {strings.sendAnyway}
          </Button>
          <Button
            type="button"
            variant="brand"
            onClick={onEdit}
            className="min-h-11"
          >
            {strings.edit}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
