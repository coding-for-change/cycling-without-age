"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, ChevronLeft, Info, Megaphone } from "lucide-react";
import { toast } from "sonner";
import type { MarkdownToolLabels } from "@/components/markdown-editor";
import { Marker, MarkerContent, MarkerIcon } from "@/components/ui/marker";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import type { Locale } from "@/lib/format";
import { formatMessage } from "@/lib/i18n/format";
import { lockWebViewScroll } from "@/lib/native/keyboard";
import { cn } from "@/lib/utils";
import { useViewerTimeZone } from "@/lib/viewer-time";
import { loadMessagesAction, markReadAction } from "../actions";
import type { ChatMessageView } from "../schemas";
import { ChatAvatar } from "./chat-avatar";
import { ChatComposer } from "./chat-composer";
import { followsLabels } from "./group-picks";
import { ConversationInfo, useInfoParam } from "./conversation-info";
import { RelativeTime } from "./local-time";
import { formatMessageDay, messageDayKey } from "./message-day";
import {
  acknowledgeRemoval,
  markRead,
  prependMessages,
  setMessages,
  setReads,
  useChatConnected,
  useConversation,
  useFailed,
  useIsOnline,
  useMessages,
  useReads,
  useRemovedFrom,
  useRosterVersion,
  useTypingUsers,
} from "./chat-store";
import { KeepChattingButton } from "./keep-chatting-button";
import {
  DeleteMessageDialog,
  MessageActionSheet,
  permissionsFor,
  useMessageCommands,
  type MessageActionHandlers,
  type MessagePermissions,
} from "./message-actions";
import { MessageRow } from "./message-row";
import { resendChatMessage } from "./send-message";
import type { ChatStrings } from "./strings";
import { TypingIndicator } from "./typing-indicator";
import { useChatPeople } from "./use-chat-people";
import type { ConversationView } from "./types";

const GROUP_WINDOW_MS = 5 * 60_000;

const sameBlock = (a: ChatMessageView, b: ChatMessageView, timeZone: string) =>
  a.kind === "text" &&
  b.kind === "text" &&
  a.senderId === b.senderId &&
  messageDayKey(a.createdAt, timeZone) ===
    messageDayKey(b.createdAt, timeZone) &&
  Math.abs(new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) <
    GROUP_WINDOW_MS;

function FailedRow({
  message,
  ...rest
}: Omit<ComponentProps<typeof MessageRow>, "failed">) {
  const failed = useFailed(message.clientId);

  return (
    <MessageRow
      message={message}
      failed={failed}
      {...rest}
    />
  );
}

const ROSTER_REFRESH_MS = 300;

export function ConversationThread({
  view,
  home,
  strings,
  markdown,
  language,
  notation,
}: {
  view: ConversationView;
  home: string;
  strings: ChatStrings;
  markdown: MarkdownToolLabels;
  language: string;
  notation: Locale;
}) {
  const conversationId = view.conversation.id;
  const viewerId = view.viewerId;
  const timeZone = useViewerTimeZone();
  const infoPanel = useInfoParam();
  const router = useRouter();
  const rosterVersion = useRosterVersion(conversationId);
  const seenRoster = useRef(rosterVersion);

  useEffect(() => lockWebViewScroll(), []);

  useEffect(() => {
    if (rosterVersion === seenRoster.current) return;
    seenRoster.current = rosterVersion;
    const timer = setTimeout(() => router.refresh(), ROSTER_REFRESH_MS);
    return () => clearTimeout(timer);
  }, [rosterVersion, router]);

  const initialReads = useMemo(
    () => new Map(Object.entries(view.reads)),
    [view.reads],
  );

  const live = useConversation(conversationId);
  const removed = useRemovedFrom(conversationId);
  const removedNotice = strings.thread.removed;

  useEffect(() => {
    if (!removed) return;
    acknowledgeRemoval(conversationId);
    toast(removedNotice);
    router.replace(`${home}/chat`, { transitionTypes: ["pop"] });
  }, [removed, conversationId, removedNotice, home, router]);
  const conversation = live ?? view.conversation;
  const messages = useMessages(conversationId, view.messages);
  const reads = useReads(conversationId, initialReads);
  const typingUserIds = useTypingUsers(conversationId);
  const connected = useChatConnected();
  const peerOnline = useIsOnline(
    view.conversation.otherUserId,
    view.members.find(
      (member) => member.userId === view.conversation.otherUserId,
    )?.online ?? false,
  );

  const [replyTo, setReplyTo] = useState<ChatMessageView | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{
    message: ChatMessageView;
    allowed: MessagePermissions;
  } | null>(null);
  const [deleting, setDeleting] = useState<ChatMessageView | null>(null);
  const commands = useMessageCommands(viewerId, strings);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  const faces = useMemo(
    () => [...view.members, ...view.people],
    [view.members, view.people],
  );
  const people = useChatPeople(conversationId, faces, [
    ...messages.flatMap((message) => [
      message.senderId,
      message.replyTo?.senderId,
      message.text ? null : message.meta?.actorUserId,
    ]),
    ...typingUserIds,
    replyTo?.senderId,
  ]);

  const nameOf = (userId: string | null) =>
    userId === null
      ? strings.deletedAccount
      : (people.get(userId)?.name ?? strings.deletedAccount);

  useEffect(() => {
    setMessages(conversationId, view.messages);
    setReads(
      conversationId,
      Object.entries(view.reads).map(([userId, lastReadSeq]) => ({
        userId,
        lastReadSeq,
      })),
    );
  }, [conversationId, view.messages, view.reads]);

  const lastSeq = messages.reduce(
    (highest, message) => Math.max(highest, message.seq),
    0,
  );

  useEffect(() => {
    if (lastSeq <= 0) return;
    markRead(conversationId, lastSeq);
    void markReadAction({ conversationId, seq: lastSeq });
  }, [conversationId, lastSeq]);

  const oldestSeq = messages.find((message) => message.seq > 0)?.seq ?? 0;
  const hasOlder = oldestSeq > 1;

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasOlder) return;

    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      setLoadingOlder(true);
      void loadMessagesAction({ conversationId, beforeSeq: oldestSeq })
        .then((result) => {
          if (result.ok) prependMessages(conversationId, result.messages);
        })
        .finally(() => setLoadingOlder(false));
    });

    observer.observe(node);
    return () => observer.disconnect();
  }, [conversationId, oldestSeq, hasOlder]);

  const others = Math.max(0, conversation.memberCount - 1);
  const lastOwn = [...messages]
    .reverse()
    .find((message) => message.senderId === viewerId && message.seq > 0);

  const receiptFor = (message: ChatMessageView) => {
    if (message.senderId !== viewerId || others === 0)
      return { receipt: null, seenByEveryone: false };
    let seen = 0;
    for (const [userId, seq] of reads)
      if (userId !== viewerId && seq >= message.seq) seen += 1;
    seen = Math.min(seen, others);
    return {
      receipt:
        lastOwn?.id === message.id && seen > 0
          ? conversation.kind === "direct"
            ? strings.thread.seen
            : formatMessage(strings.thread.seenBy, { count: seen }, language)
          : null,
      seenByEveryone: seen === others,
    };
  };

  const typingNames = typingUserIds
    .filter((userId) => userId !== viewerId)
    .map((userId) => nameOf(userId));

  const frozenAt = conversation.frozenAt;
  const locked =
    conversation.announcementOnly && conversation.me.role !== "owner";
  const canWrite = !locked && !frozenAt;
  const allowedFor = (message: ChatMessageView, now: number) =>
    permissionsFor(message, {
      viewerId,
      frozen: frozenAt !== null,
      canWrite,
      now,
    });
  const [renderedAt] = useState(() => Date.now());

  const handlers: MessageActionHandlers = {
    onReact: (message, emoji) => void commands.react(message, emoji),
    onReply: setReplyTo,
    onCopy: (message) => void commands.copy(message),
    onEdit: (message) => {
      if (allowedFor(message, Date.now()).edit) setEditingId(message.id);
      else toast.error(strings.errors.editWindowClosed);
    },
    onDelete: setDeleting,
  };

  const openActions = (message: ChatMessageView) => {
    if (message.deletedAt !== null || message.seq < 0) return;
    setSheet({ message, allowed: allowedFor(message, Date.now()) });
  };

  const shutForGood =
    view.event?.cancelled === true && conversation.me.role !== "owner";

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-canvas pb-[var(--keyboard-inset,0px)] transition-[padding] duration-250 ease-[cubic-bezier(0.32,0.72,0,1)] md:static md:z-auto md:min-h-0 md:w-full md:flex-1">
      <header className="flex shrink-0 items-center gap-3 border-b border-line px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 md:pt-3">
        <Link
          href={`${home}/chat`}
          transitionTypes={["pop"]}
          aria-label={strings.thread.back}
          className="-ml-2 grid size-9 place-items-center rounded-full text-ink-soft hover:bg-canvas-deep hover:text-ink md:hidden"
        >
          <ChevronLeft className="size-5" />
        </Link>

        <ChatAvatar
          svg={view.display.avatarSvg}
          photoUrl={view.display.photoUrl}
          online={peerOnline}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold text-ink">
            {(conversation.kind === "group" ? conversation.title : null) ||
              view.display.name ||
              strings.deletedAccount}
          </span>
          <span className="truncate text-xs text-ink-soft">
            {conversation.kind === "direct"
              ? peerOnline
                ? strings.thread.online
                : strings.thread.offline
              : [
                  formatMessage(
                    strings.newChat.people,
                    { count: conversation.memberCount },
                    language,
                  ),
                  conversation.followsRole
                    ? followsLabels(strings.newChat)[conversation.followsRole]
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
          </span>
        </div>

        {conversation.kind === "group" ? (
          <Link
            href={infoPanel.openHref}
            scroll={false}
            replace
            aria-label={strings.info.open}
            title={strings.info.open}
            className="-mr-2 grid size-9 place-items-center rounded-full text-ink-soft hover:bg-canvas-deep hover:text-ink"
          >
            <Info className="size-5" />
          </Link>
        ) : null}
      </header>

      {conversation.kind === "group" ? (
        <ConversationInfo
          conversation={conversation}
          members={view.members}
          memberIds={view.memberIds}
          successors={view.successors}
          management={view.management}
          viewerId={viewerId}
          home={home}
          strings={strings}
          language={language}
        />
      ) : null}

      {!connected ? (
        <Marker className="shrink-0 bg-canvas-deep px-4 py-1.5 text-2sm">
          <MarkerContent>{strings.thread.reconnecting}</MarkerContent>
        </Marker>
      ) : null}

      <MessageScrollerProvider
        defaultScrollPosition="end"
        autoScroll
      >
        <MessageScroller className="min-h-0 flex-1">
          <MessageScrollerViewport className="px-4">
            <MessageScrollerContent className="gap-0 py-4">
              <div
                ref={sentinel}
                aria-hidden
                className="h-px shrink-0"
              />

              {loadingOlder ? (
                <Marker
                  variant="separator"
                  className="mb-3"
                >
                  <MarkerContent>{strings.thread.loadOlder}</MarkerContent>
                </Marker>
              ) : null}

              {messages.map((message, index) => {
                const previous = messages[index - 1];
                const next = messages[index + 1];
                const newDay =
                  !previous ||
                  messageDayKey(previous.createdAt, timeZone) !==
                    messageDayKey(message.createdAt, timeZone);

                if (message.kind === "system")
                  return (
                    <MessageScrollerItem
                      key={message.id}
                      messageId={message.id}
                      className={cn("flex flex-col", index > 0 && "mt-3")}
                    >
                      {newDay ? (
                        <Marker
                          variant="separator"
                          className="mb-3"
                        >
                          <MarkerContent>
                            {formatMessageDay(
                              message.createdAt,
                              notation,
                              timeZone,
                            )}
                          </MarkerContent>
                        </Marker>
                      ) : null}
                      <Marker className="justify-center text-2sm">
                        <MarkerContent className="text-center">
                          {message.meta
                            ? formatMessage(
                                strings.system[message.meta.type],
                                {
                                  name:
                                    message.text ||
                                    nameOf(message.meta.actorUserId),
                                },
                                language,
                              )
                            : ""}
                        </MarkerContent>
                      </Marker>
                    </MessageScrollerItem>
                  );

                const own = message.senderId === viewerId;
                const sender = message.senderId
                  ? people.get(message.senderId)
                  : undefined;
                const groupedWithPrevious =
                  previous !== undefined &&
                  sameBlock(previous, message, timeZone);
                const groupedWithNext =
                  next !== undefined && sameBlock(message, next, timeZone);
                const { receipt, seenByEveryone } = receiptFor(message);

                return (
                  <MessageScrollerItem
                    key={message.id}
                    messageId={message.id}
                    className={cn(
                      "flex flex-col",
                      index > 0 && (groupedWithPrevious ? "mt-0.5" : "mt-3"),
                    )}
                  >
                    {newDay ? (
                      <Marker
                        variant="separator"
                        className="mb-3"
                      >
                        <MarkerContent>
                          {formatMessageDay(
                            message.createdAt,
                            notation,
                            timeZone,
                          )}
                        </MarkerContent>
                      </Marker>
                    ) : null}

                    <FailedRow
                      message={message}
                      own={own}
                      senderName={sender?.name ?? strings.deletedAccount}
                      senderAvatarSvg={sender?.avatarSvg ?? null}
                      senderPhotoUrl={sender?.photoUrl ?? null}
                      showAvatar={!groupedWithNext}
                      showName={
                        conversation.kind === "group" &&
                        !own &&
                        !groupedWithPrevious
                      }
                      receipt={receipt}
                      seenByEveryone={seenByEveryone}
                      replyName={
                        message.replyTo
                          ? nameOf(message.replyTo.senderId)
                          : null
                      }
                      viewerId={viewerId}
                      allowed={allowedFor(message, renderedAt)}
                      editing={editingId === message.id}
                      handlers={handlers}
                      onOpenActions={openActions}
                      onSave={commands.save}
                      onCancelEdit={() => setEditingId(null)}
                      nameOf={(userId) => nameOf(userId)}
                      language={language}
                      onRetry={(failedMessage) =>
                        void resendChatMessage(failedMessage, viewerId)
                      }
                      strings={strings}
                      notation={notation}
                    />
                  </MessageScrollerItem>
                );
              })}

              {typingNames.length > 0 ? (
                <TypingIndicator
                  names={typingNames}
                  strings={strings.thread}
                  language={language}
                  showNames={conversation.kind === "group"}
                />
              ) : null}
            </MessageScrollerContent>
          </MessageScrollerViewport>

          <MessageScrollerButton>
            <ArrowDown aria-hidden />
            <span className="sr-only">{strings.thread.jumpToLatest}</span>
          </MessageScrollerButton>
        </MessageScroller>
      </MessageScrollerProvider>

      <MessageActionSheet
        target={sheet}
        onClose={() => setSheet(null)}
        viewerId={viewerId}
        language={language}
        strings={strings}
        handlers={handlers}
      />
      <DeleteMessageDialog
        target={deleting}
        onClose={() => setDeleting(null)}
        onConfirm={commands.remove}
        strings={strings}
      />

      {frozenAt ? (
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-t border-line bg-canvas-deep px-4 py-3">
          <div className="min-w-0 flex-1 basis-60">
            <p className="flex items-baseline gap-2 text-sm font-medium text-ink">
              {strings.thread.frozen.title}
              <RelativeTime
                value={frozenAt}
                words={language}
                className="text-xs font-normal text-ink-faint"
              />
            </p>
            <p className="text-2sm text-ink-soft">
              {view.event?.cancelled
                ? strings.thread.frozen.cancelled
                : strings.thread.frozen.body}
            </p>
          </div>
          {shutForGood ? null : (
            <KeepChattingButton
              conversationId={conversationId}
              strings={strings}
            />
          )}
        </div>
      ) : null}

      {locked ? (
        <Marker className="shrink-0 border-t border-line px-4 py-4 text-2sm">
          <MarkerIcon>
            <Megaphone />
          </MarkerIcon>
          <MarkerContent>
            {view.event
              ? strings.thread.announcementLockedAdmins
              : strings.thread.announcementLocked}
          </MarkerContent>
        </Marker>
      ) : (
        <ChatComposer
          key={conversationId}
          conversationId={conversationId}
          senderId={viewerId}
          replyTo={replyTo}
          replyName={replyTo ? nameOf(replyTo.senderId) : null}
          onCancelReply={() => setReplyTo(null)}
          disabled={frozenAt !== null}
          strings={strings.composer}
          markdown={markdown}
          errors={strings.errors}
          language={language}
        />
      )}
    </div>
  );
}
