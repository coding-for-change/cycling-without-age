"use client";

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { Check, CheckCheck, Reply } from "lucide-react";
import { RichText } from "@/components/markdown";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageHeader,
} from "@/components/ui/message";
import { useMessageScroller } from "@/components/ui/message-scroller";
import { haptics } from "@/lib/native/haptics";
import type { Locale } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ChatMessageView } from "../schemas";
import { ChatAvatar } from "./chat-avatar";
import {
  BubbleReactions,
  MessageHoverBar,
  type MessageActionHandlers,
  type MessagePermissions,
} from "./message-actions";
import { MessageEditor } from "./message-editor";
import { LocalTime } from "./local-time";
import { stripPreview } from "./preview";
import type { ChatStrings } from "./strings";

const SWIPE_INTENT_PX = 8;
const SWIPE_MAX_PX = 72;
const SWIPE_ARM_PX = 56;
const LONG_PRESS_MS = 450;

export function MessageRow({
  message,
  own,
  senderName,
  senderAvatarSvg,
  senderPhotoUrl,
  showAvatar,
  showName,
  receipt,
  seenByEveryone,
  failed,
  replyName,
  onRetry,
  strings,
  notation,
  viewerId,
  allowed,
  editing,
  handlers,
  onOpenActions,
  onSave,
  onCancelEdit,
  nameOf,
  language,
}: {
  message: ChatMessageView;
  own: boolean;
  senderName: string | null;
  senderAvatarSvg: string | null;
  senderPhotoUrl: string | null;
  showAvatar: boolean;
  showName: boolean;
  receipt: string | null;
  seenByEveryone: boolean;
  failed: boolean;
  replyName: string | null;
  onRetry: (message: ChatMessageView) => void;
  strings: ChatStrings;
  notation: Locale;
  viewerId: string;
  allowed: MessagePermissions;
  editing: boolean;
  handlers: MessageActionHandlers;
  onOpenActions: (message: ChatMessageView) => void;
  onSave: (message: ChatMessageView, text: string) => Promise<boolean>;
  onCancelEdit: () => void;
  nameOf: (userId: string) => string;
  language: string;
}) {
  const { scrollToMessage } = useMessageScroller();
  const [offset, setOffset] = useState(0);
  const armed = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const horizontal = useRef(false);
  const press = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressed = useRef(false);
  const touch = useRef(false);

  const cancelPress = () => {
    if (press.current) clearTimeout(press.current);
    press.current = null;
  };

  useEffect(() => cancelPress, []);

  const openActions = () => {
    cancelPress();
    pressed.current = true;
    origin.current = null;
    setOffset(0);
    onOpenActions(message);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    touch.current = event.pointerType !== "mouse";
    if (!touch.current || editing) return;
    origin.current = { x: event.clientX, y: event.clientY };
    horizontal.current = false;
    armed.current = false;
    pressed.current = false;
    cancelPress();
    press.current = setTimeout(openActions, LONG_PRESS_MS);
  };

  const onContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    if (!touch.current || editing) return;
    event.preventDefault();
    if (!pressed.current) openActions();
  };

  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!pressed.current) return;
    pressed.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = origin.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > SWIPE_INTENT_PX || Math.abs(dy) > SWIPE_INTENT_PX)
      cancelPress();
    if (!allowed.reply) return;

    if (!horizontal.current) {
      if (Math.abs(dy) > SWIPE_INTENT_PX && Math.abs(dy) > Math.abs(dx)) {
        origin.current = null;
        return;
      }
      if (dx <= SWIPE_INTENT_PX) return;
      horizontal.current = true;
    }

    const next = Math.min(SWIPE_MAX_PX, Math.max(0, dx - SWIPE_INTENT_PX));
    setOffset(next);
    if (next >= SWIPE_ARM_PX && !armed.current) {
      armed.current = true;
      haptics.tap();
    }
    if (next < SWIPE_ARM_PX) armed.current = false;
  };

  const onPointerEnd = () => {
    cancelPress();
    if (armed.current) handlers.onReply(message);
    armed.current = false;
    horizontal.current = false;
    origin.current = null;
    setOffset(0);
  };

  const deleted = message.deletedAt !== null;
  const pending = message.seq < 0;
  const quoted = message.replyTo;

  return (
    <div className="group/row relative">
      <span
        aria-hidden
        style={{ opacity: Math.min(1, offset / SWIPE_ARM_PX) }}
        className="pointer-events-none absolute inset-y-0 left-0 flex items-center text-ink-faint"
      >
        <Reply className="size-4" />
      </span>

      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onContextMenu={onContextMenu}
        onClickCapture={onClickCapture}
        style={{ transform: `translateX(${offset}px)` }}
        className={cn(
          "touch-pan-y",
          offset === 0 &&
            "transition-transform duration-200 motion-reduce:transition-none",
        )}
      >
        <Message align={own ? "end" : "start"}>
          <MessageAvatar
            className={cn(
              "bg-transparent group-has-data-[slot=bubble-reactions]/message:-translate-y-8",
              !showAvatar && "invisible",
            )}
          >
            <ChatAvatar
              svg={senderAvatarSvg}
              photoUrl={senderPhotoUrl}
            />
          </MessageAvatar>

          <MessageContent>
            {showName && senderName ? (
              <MessageHeader>{senderName}</MessageHeader>
            ) : null}

            {editing ? (
              <MessageEditor
                initial={message.text}
                onSave={(text) => onSave(message, text)}
                onCancel={onCancelEdit}
                strings={strings.actions}
              />
            ) : (
              <Bubble
                variant={own ? "default" : "secondary"}
                className={cn(
                  "pointer-coarse:select-none [-webkit-touch-callout:none]",
                  own
                    ? "*:data-[slot=bubble-content]:bg-mint-deep *:data-[slot=bubble-content]:text-white"
                    : "*:data-[slot=bubble-content]:bg-canvas-deep *:data-[slot=bubble-content]:text-ink",
                  pending && "opacity-70",
                )}
              >
                <BubbleContent
                  className={cn(
                    "rounded-[1.25rem] px-3 py-1.5 leading-normal",
                    own && "[&_a]:text-white [&_a]:underline",
                    "[&_code]:bg-current/10",
                  )}
                >
                  {quoted ? (
                    <button
                      type="button"
                      onClick={() => scrollToMessage(quoted.id)}
                      className="mb-1 block w-full border-l-2 border-current/40 pl-2 text-left text-2sm opacity-80"
                    >
                      <span className="block font-medium">{replyName}</span>
                      <span className="block truncate">
                        {stripPreview(quoted.text, 80)}
                      </span>
                    </button>
                  ) : null}

                  <div className="flex flex-wrap items-end justify-end gap-x-2">
                    <div className="min-w-0 grow">
                      {deleted ? (
                        <span className="italic opacity-70">
                          {strings.thread.deleted}
                        </span>
                      ) : (
                        <RichText
                          text={message.text}
                          variant="chat"
                        />
                      )}
                    </div>
                    <span className="ml-auto flex shrink-0 items-center gap-1 text-xs leading-4 opacity-70 select-none">
                      {message.editedAt && !deleted ? (
                        <span>{strings.thread.edited}</span>
                      ) : null}
                      <LocalTime
                        value={message.createdAt}
                        notation={notation}
                      />
                      {own && !pending && !failed ? (
                        <span
                          title={receipt ?? undefined}
                          aria-label={receipt ?? undefined}
                          className="inline-flex"
                        >
                          {seenByEveryone ? (
                            <CheckCheck className="size-3.5" />
                          ) : (
                            <Check className="size-3.5" />
                          )}
                        </span>
                      ) : null}
                    </span>
                  </div>
                </BubbleContent>
                <MessageHoverBar
                  message={message}
                  own={own}
                  viewerId={viewerId}
                  allowed={allowed}
                  language={language}
                  strings={strings}
                  handlers={handlers}
                />
              </Bubble>
            )}

            {deleted || editing ? null : (
              <BubbleReactions
                reactions={message.reactions}
                viewerId={viewerId}
                own={own}
                disabled={!allowed.react}
                onToggle={(emoji) => handlers.onReact(message, emoji)}
                nameOf={nameOf}
                language={language}
                strings={strings.actions}
              />
            )}

            {failed ? (
              <MessageFooter className="gap-1.5 text-ink-faint">
                <span className="text-red-ink">{strings.composer.notSent}</span>
                <button
                  type="button"
                  onClick={() => onRetry(message)}
                  className="underline underline-offset-2"
                >
                  {strings.composer.retry}
                </button>
              </MessageFooter>
            ) : null}
          </MessageContent>
        </Message>
      </div>
    </div>
  );
}
