"use client";

import { useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import {
  Copy,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Reply,
  SmilePlus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { formatMessage } from "@/lib/i18n/format";
import { haptics } from "@/lib/native/haptics";
import { cn } from "@/lib/utils";
import {
  deleteMessageAction,
  editMessageAction,
  toggleReactionAction,
  type ChatActionError,
} from "../actions";
import type { ChatMessageView, ReactionView } from "../schemas";
import { setReactions, snapshot, upsertMessage } from "./chat-store";
import {
  toggledReactions,
  type MessagePermissions,
} from "./message-permissions";
import { stripPreview } from "./preview";
import type { ChatStrings } from "./strings";

export { permissionsFor, type MessagePermissions } from "./message-permissions";

export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;

const ReactionPicker = dynamic(() => import("./reaction-picker"), {
  ssr: false,
  loading: () => <div className="h-80" />,
});

const errorText = (strings: ChatStrings, error: ChatActionError) =>
  ({
    notMember: strings.errors.notMember,
    frozen: strings.errors.frozen,
    tooLong: strings.errors.tooLong,
    notSender: strings.errors.notSender,
    editWindowClosed: strings.errors.editWindowClosed,
    rateLimited: strings.errors.rateLimited,
  })[error as string] ?? strings.errors.generic;

const currentReactions = (message: ChatMessageView) =>
  snapshot()
    .messages.get(message.conversationId)
    ?.find((row) => row.id === message.id)?.reactions ?? message.reactions;

export function useMessageCommands(viewerId: string, strings: ChatStrings) {
  const fail = (error: ChatActionError) => {
    haptics.error();
    toast.error(errorText(strings, error));
  };

  const react = async (message: ChatMessageView, emoji: string) => {
    const before = currentReactions(message);
    haptics.tap();
    setReactions(
      message.conversationId,
      message.id,
      toggledReactions(before, emoji, viewerId),
    );
    const result = await toggleReactionAction({ messageId: message.id, emoji });
    if (result.ok) {
      setReactions(message.conversationId, message.id, result.reactions);
      return;
    }
    setReactions(message.conversationId, message.id, before);
    fail(result.error);
  };

  const copy = (message: ChatMessageView) =>
    navigator.clipboard.writeText(message.text).then(
      () => toast.success(strings.actions.copied),
      () => fail("generic"),
    );

  const save = async (message: ChatMessageView, text: string) => {
    const result = await editMessageAction({ messageId: message.id, text });
    if (!result.ok) {
      fail(result.error);
      return false;
    }
    upsertMessage(result.message);
    haptics.success();
    return true;
  };

  const remove = async (message: ChatMessageView) => {
    const result = await deleteMessageAction({ messageId: message.id });
    if (!result.ok) {
      fail(result.error);
      return false;
    }
    upsertMessage(result.message);
    haptics.success();
    return true;
  };

  return { react, copy, save, remove };
}

const QUICK =
  "grid size-11 place-items-center rounded-full text-2xl transition-transform hover:bg-canvas-deeper active:scale-90 focus-visible:ring-2 focus-visible:ring-ink focus-visible:outline-none motion-reduce:transition-none";

function QuickReactions({
  mine,
  onPick,
  onMore,
  strings,
}: {
  mine: Set<string>;
  onPick: (emoji: string) => void;
  onMore: () => void;
  strings: ChatStrings["actions"];
}) {
  return (
    <div className="flex items-center justify-between gap-1">
      {QUICK_REACTIONS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          aria-pressed={mine.has(emoji)}
          onClick={() => onPick(emoji)}
          className={cn(QUICK, mine.has(emoji) && "bg-mint-tint")}
        >
          {emoji}
        </button>
      ))}
      <button
        type="button"
        onClick={onMore}
        aria-label={strings.moreReactions}
        title={strings.moreReactions}
        className={cn(QUICK, "bg-canvas text-ink-soft")}
      >
        <Plus className="size-5" />
      </button>
    </div>
  );
}

const ROW =
  "flex min-h-13 w-full items-center gap-3 rounded-xl px-3.5 text-left text-base font-medium transition-colors hover:bg-canvas-deeper focus-visible:ring-2 focus-visible:ring-ink focus-visible:outline-none motion-reduce:transition-none";

function SheetRow({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(ROW, danger && "text-red-ink")}
    >
      <span
        aria-hidden
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg [&>svg]:size-4",
          danger ? "bg-red-tint" : "bg-canvas text-ink",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  );
}

export type MessageActionHandlers = {
  onReact: (message: ChatMessageView, emoji: string) => void;
  onReply: (message: ChatMessageView) => void;
  onCopy: (message: ChatMessageView) => void;
  onEdit: (message: ChatMessageView) => void;
  onDelete: (message: ChatMessageView) => void;
};

export function MessageActionSheet({
  target,
  onClose,
  viewerId,
  language,
  strings,
  handlers,
}: {
  target: { message: ChatMessageView; allowed: MessagePermissions } | null;
  onClose: () => void;
  viewerId: string;
  language: string;
  strings: ChatStrings;
  handlers: MessageActionHandlers;
}) {
  const [picking, setPicking] = useState(false);
  const actions = strings.actions;
  const message = target?.message;
  const allowed = target?.allowed;
  const mine = new Set(
    (message?.reactions ?? [])
      .filter((reaction) => reaction.userIds.includes(viewerId))
      .map((reaction) => reaction.emoji),
  );

  const run = (handler: (message: ChatMessageView) => void) => () => {
    if (!message) return;
    onClose();
    handler(message);
  };

  const pick = (emoji: string) => {
    if (!message) return;
    onClose();
    handlers.onReact(message, emoji);
  };

  return (
    <Drawer
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      onAnimationEnd={(open) => {
        if (!open) setPicking(false);
      }}
      repositionInputs={false}
    >
      <DrawerContent className="bg-canvas-deep data-[vaul-drawer-direction=bottom]:max-h-[90svh] data-[vaul-drawer-direction=bottom]:rounded-t-(--r-tile)">
        <DrawerHeader className="sr-only">
          <DrawerTitle>{actions.menu}</DrawerTitle>
          <DrawerDescription>
            {message && message.deletedAt === null
              ? stripPreview(message.text, 80)
              : ""}
          </DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-3 px-2 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {allowed?.react ? (
            picking ? (
              <ReactionPicker
                language={language}
                strings={actions}
                onPick={pick}
              />
            ) : (
              <div className="px-2">
                <QuickReactions
                  mine={mine}
                  onPick={pick}
                  onMore={() => setPicking(true)}
                  strings={actions}
                />
              </div>
            )
          ) : null}
          {picking ? null : (
            <div className="flex flex-col gap-1">
              {allowed?.reply ? (
                <SheetRow
                  icon={<Reply />}
                  label={strings.composer.reply}
                  onClick={run(handlers.onReply)}
                />
              ) : null}
              {message && message.deletedAt === null ? (
                <SheetRow
                  icon={<Copy />}
                  label={actions.copy}
                  onClick={run(handlers.onCopy)}
                />
              ) : null}
              {allowed?.edit ? (
                <SheetRow
                  icon={<Pencil />}
                  label={actions.edit}
                  onClick={run(handlers.onEdit)}
                />
              ) : null}
              {allowed?.remove ? (
                <SheetRow
                  icon={<Trash2 />}
                  label={actions.delete}
                  onClick={run(handlers.onDelete)}
                  danger
                />
              ) : null}
            </div>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

const BAR_BUTTON =
  "grid size-8 place-items-center rounded-full text-ink-soft hover:bg-canvas-deep hover:text-ink focus-visible:ring-2 focus-visible:ring-ink focus-visible:outline-none data-[state=open]:bg-canvas-deep data-[state=open]:text-ink";

export function MessageHoverBar({
  message,
  own,
  viewerId,
  allowed,
  language,
  strings,
  handlers,
}: {
  message: ChatMessageView;
  own: boolean;
  viewerId: string;
  allowed: MessagePermissions;
  language: string;
  strings: ChatStrings;
  handlers: MessageActionHandlers;
}) {
  const [reacting, setReacting] = useState(false);
  const [picking, setPicking] = useState(false);
  const [menu, setMenu] = useState(false);
  const actions = strings.actions;
  const copyable = message.deletedAt === null && message.seq > 0;
  const mine = new Set(
    message.reactions
      .filter((reaction) => reaction.userIds.includes(viewerId))
      .map((reaction) => reaction.emoji),
  );

  if (!allowed.react && !allowed.reply && !copyable) return null;

  const pick = (emoji: string) => {
    setReacting(false);
    handlers.onReact(message, emoji);
  };

  return (
    <div
      className={cn(
        "absolute top-1/2 z-10 hidden -translate-y-1/2 items-center gap-0.5 rounded-full border border-line bg-canvas p-0.5 opacity-0 shadow-lift transition-opacity group-focus-within/row:opacity-100 group-hover/row:opacity-100 has-data-[state=open]:opacity-100 md:flex motion-reduce:transition-none",
        own ? "right-full mr-2" : "left-full ml-2",
      )}
    >
      {allowed.react ? (
        <Popover
          open={reacting}
          onOpenChange={(open) => {
            setReacting(open);
            if (!open) setPicking(false);
          }}
        >
          <PopoverTrigger
            aria-label={actions.react}
            title={actions.react}
            className={BAR_BUTTON}
          >
            <SmilePlus className="size-4" />
          </PopoverTrigger>
          <PopoverContent
            side="top"
            align={own ? "end" : "start"}
            className={cn(
              "rounded-2xl border-line bg-canvas-deep p-1.5",
              picking ? "w-88 px-0 pt-2" : "w-auto",
            )}
          >
            {picking ? (
              <ReactionPicker
                language={language}
                strings={actions}
                onPick={pick}
              />
            ) : (
              <QuickReactions
                mine={mine}
                onPick={pick}
                onMore={() => setPicking(true)}
                strings={actions}
              />
            )}
          </PopoverContent>
        </Popover>
      ) : null}

      {allowed.reply ? (
        <button
          type="button"
          onClick={() => handlers.onReply(message)}
          aria-label={strings.composer.reply}
          title={strings.composer.reply}
          className={BAR_BUTTON}
        >
          <Reply className="size-4" />
        </button>
      ) : null}

      {copyable ? (
        <DropdownMenu
          open={menu}
          onOpenChange={setMenu}
        >
          <DropdownMenuTrigger
            aria-label={actions.more}
            title={actions.more}
            className={BAR_BUTTON}
          >
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align={own ? "end" : "start"}>
            <DropdownMenuItem onSelect={() => handlers.onCopy(message)}>
              <Copy />
              {actions.copy}
            </DropdownMenuItem>
            {allowed.edit ? (
              <DropdownMenuItem onSelect={() => handlers.onEdit(message)}>
                <Pencil />
                {actions.edit}
              </DropdownMenuItem>
            ) : null}
            {allowed.remove ? (
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => handlers.onDelete(message)}
              >
                <Trash2 />
                {actions.delete}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}

export function DeleteMessageDialog({
  target,
  onClose,
  onConfirm,
  strings,
}: {
  target: ChatMessageView | null;
  onClose: () => void;
  onConfirm: (message: ChatMessageView) => Promise<boolean>;
  strings: ChatStrings;
}) {
  const [pending, setPending] = useState(false);
  const actions = strings.actions;

  const confirm = async () => {
    if (!target) return;
    haptics.tap();
    setPending(true);
    const done = await onConfirm(target);
    setPending(false);
    if (done) onClose();
  };

  return (
    <AlertDialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <AlertDialogContent
        size="sm"
        aria-busy={pending}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{actions.deleteTitle}</AlertDialogTitle>
          <AlertDialogDescription className="text-ink-soft">
            {actions.deleteBody}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel
            disabled={pending}
            className="min-h-11 border-line"
          >
            {actions.cancel}
          </AlertDialogCancel>
          <Button
            variant="brand"
            disabled={pending}
            onClick={confirm}
            className="min-h-11"
          >
            {pending ? <Loader2 className="animate-spin" /> : null}
            {actions.delete}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function BubbleReactions({
  reactions,
  viewerId,
  own,
  disabled,
  onToggle,
  nameOf,
  language,
  strings,
}: {
  reactions: ReactionView[];
  viewerId: string;
  own: boolean;
  disabled: boolean;
  onToggle: (emoji: string) => void;
  nameOf: (userId: string) => string;
  language: string;
  strings: ChatStrings["actions"];
}) {
  if (reactions.length === 0) return null;

  return (
    <div
      data-slot="bubble-reactions"
      className={cn(
        "-mt-1.5 flex flex-wrap gap-1 px-1",
        own ? "justify-end" : "justify-start",
      )}
    >
      {reactions.map((reaction) => {
        const mine = reaction.userIds.includes(viewerId);
        const count = reaction.userIds.length;
        return (
          <button
            key={reaction.emoji}
            type="button"
            disabled={disabled}
            aria-pressed={mine}
            aria-label={formatMessage(
              strings.reaction,
              { emoji: reaction.emoji, count },
              language,
            )}
            title={reaction.userIds.map(nameOf).join(", ")}
            onClick={() => onToggle(reaction.emoji)}
            className={cn(
              "relative inline-flex min-h-7 items-center gap-1 rounded-full border px-2 text-sm leading-none tabular-nums transition-colors before:absolute before:-inset-1 before:content-[''] disabled:cursor-default motion-reduce:transition-none",
              mine
                ? "border-mint-deep bg-mint-tint text-mint-ink"
                : "border-line bg-canvas text-ink-soft enabled:hover:bg-canvas-deep",
            )}
          >
            <span aria-hidden>{reaction.emoji}</span>
            {count > 1 ? <span aria-hidden>{count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
