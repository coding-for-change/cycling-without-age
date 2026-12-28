"use client";

import type { ReactNode } from "react";
import { Ban, Copy, Flag, Reply, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { haptics } from "@/lib/native/haptics";
import type { ChatMessageView } from "../schemas";
import type { ChatStrings } from "./strings";

export type MessageActions = {
  onReply: (message: ChatMessageView) => void;
  onReport: (message: ChatMessageView) => void;
  onDelete: (message: ChatMessageView) => void;
};

export type BlockItem = { label: string; onSelect: () => void };

/** Opens on a right click, and on a long press on a touch screen. */
export function MessageMenu({
  message,
  own,
  disabled,
  onOpen,
  onReply,
  onReport,
  onDelete,
  block,
  strings,
  children,
}: MessageActions & {
  message: ChatMessageView;
  own: boolean;
  disabled: boolean;
  onOpen: () => void;
  /** Only in a group: a private chat has it in the chat info. */
  block: BlockItem | null;
  strings: ChatStrings;
  children: ReactNode;
}) {
  const copy = () => {
    navigator.clipboard.writeText(message.text).then(
      () => toast.success(strings.message.copied),
      () => toast.error(strings.errors.generic),
    );
  };

  return (
    <ContextMenu
      onOpenChange={(open) => {
        if (!open) return;
        onOpen();
        haptics.tap();
      }}
    >
      <ContextMenuTrigger
        asChild
        disabled={disabled}
      >
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-44">
        <ContextMenuItem
          className="min-h-9 pointer-coarse:min-h-11"
          onSelect={() => onReply(message)}
        >
          <Reply aria-hidden />
          {strings.composer.reply}
        </ContextMenuItem>
        <ContextMenuItem
          className="min-h-9 pointer-coarse:min-h-11"
          onSelect={copy}
        >
          <Copy aria-hidden />
          {strings.message.copy}
        </ContextMenuItem>
        <ContextMenuSeparator />
        {own ? (
          <ContextMenuItem
            className="min-h-9 pointer-coarse:min-h-11"
            onSelect={() => onDelete(message)}
          >
            <Trash2 aria-hidden />
            {strings.message.delete}
          </ContextMenuItem>
        ) : (
          <ContextMenuItem
            className="min-h-9 pointer-coarse:min-h-11"
            onSelect={() => onReport(message)}
          >
            <Flag aria-hidden />
            {strings.message.report}
          </ContextMenuItem>
        )}
        {block ? (
          <ContextMenuItem
            className="min-h-9 pointer-coarse:min-h-11"
            onSelect={block.onSelect}
          >
            <Ban aria-hidden />
            {block.label}
          </ContextMenuItem>
        ) : null}
      </ContextMenuContent>
    </ContextMenu>
  );
}
