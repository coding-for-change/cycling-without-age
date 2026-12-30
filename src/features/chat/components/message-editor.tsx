"use client";

import { useState, type KeyboardEvent } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MAX_MESSAGE_CHARS } from "../schemas";
import { usePointerFine } from "./chat-composer";
import type { ChatStrings } from "./strings";

export function MessageEditor({
  initial,
  onSave,
  onCancel,
  strings,
}: {
  initial: string;
  onSave: (text: string) => Promise<boolean>;
  onCancel: () => void;
  strings: ChatStrings["actions"];
}) {
  const [text, setText] = useState(initial);
  const [pending, setPending] = useState(false);
  const fine = usePointerFine();
  const trimmed = text.trim();
  const unchanged = trimmed === initial.trim();

  const save = async () => {
    if (pending || trimmed.length === 0) return;
    if (unchanged) {
      onCancel();
      return;
    }
    setPending(true);
    const done = await onSave(trimmed);
    setPending(false);
    if (done) onCancel();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
      return;
    }
    if (
      event.key === "Enter" &&
      (event.metaKey || event.ctrlKey || (fine && !event.shiftKey)) &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void save();
    }
  };

  return (
    <div className="flex w-full max-w-[min(32rem,85vw)] flex-col gap-2 self-end rounded-[1.25rem] border border-line bg-canvas p-2 shadow-sm">
      <Textarea
        autoFocus
        value={text}
        maxLength={MAX_MESSAGE_CHARS}
        aria-label={strings.editLabel}
        disabled={pending}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        onFocus={(event) =>
          event.currentTarget.setSelectionRange(
            event.currentTarget.value.length,
            event.currentTarget.value.length,
          )
        }
        className="max-h-60 min-h-11 resize-none border-0 bg-transparent px-2 py-1.5 text-base shadow-none focus-visible:ring-0 md:text-sm"
      />
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={onCancel}
          className="min-h-9 rounded-full"
        >
          {strings.cancel}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={pending || trimmed.length === 0}
          onClick={() => void save()}
          className="min-h-9 rounded-full bg-mint-deep text-white hover:bg-mint-deep/90"
        >
          {pending ? <Loader2 className="animate-spin" /> : null}
          {strings.save}
        </Button>
      </div>
    </div>
  );
}
