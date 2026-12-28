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
import { ArrowDown, ChevronLeft, Info, Megaphone } from "lucide-react";
import type { MarkdownToolLabels } from "@/components/markdown-editor";
import { BlockDialog } from "@/features/blocks/components/block-dialog";
import { BlockedNotice } from "@/features/blocks/components/blocked-notice";
import { useBlockedPeople } from "@/features/blocks/components/blocked-people";
import {
  useUnblock,
  type BlockStrings,
  type Person,
} from "@/features/blocks/components/use-unblock";
import {
  ReportDrawer,
  type Reportable,
  type ReportStrings,
} from "@/features/moderation/components/report-drawer";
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
import { CollapsedMessage } from "./collapsed-message";
import { followsLabels } from "./group-picks";
import { ConversationInfo, useInfoParam } from "./conversation-info";
import { DeleteMessageDialog } from "./delete-message-dialog";
import { DirectInfo } from "./direct-info";
import { RelativeTime } from "./local-time";
import { formatMessageDay, messageDayKey } from "./message-day";
import {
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
  useRosterVersion,
  useTypingUsers,
} from "./chat-store";
import { KeepChattingButton } from "./keep-chatting-button";
import { MessageRow } from "./message-row";
import { resendChatMessage } from "./send-message";
import type { ChatStrings } from "./strings";
import { TypingIndicator } from "./typing-indicator";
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
  reportStrings,
  blockStrings,
  markdown,
  language,
  notation,
}: {
  view: ConversationView;
  home: string;
  strings: ChatStrings;
  reportStrings: ReportStrings;
  blockStrings: BlockStrings;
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
    () =>
      new Map(
        view.members.map((member) => [member.userId, member.lastReadSeq]),
      ),
    [view.members],
  );

  const live = useConversation(conversationId);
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
  const [reportable, setReportable] = useState<Reportable | null>(null);
  const [reporting, setReporting] = useState(false);
  const [toBlock, setToBlock] = useState<Person | null>(null);
  const [asking, setAsking] = useState(false);
  const blocked = useBlockedPeople();
  const { unblock } = useUnblock(blockStrings, language);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  const people = useMemo(
    () => new Map(view.members.map((member) => [member.userId, member])),
    [view.members],
  );

  const nameOf = (userId: string | null) =>
    userId === null
      ? strings.deletedAccount
      : (people.get(userId)?.name ?? strings.deletedAccount);

  useEffect(() => {
    setMessages(conversationId, view.messages);
    setReads(
      conversationId,
      view.members.map((member) => ({
        userId: member.userId,
        lastReadSeq: member.lastReadSeq,
      })),
    );
  }, [conversationId, view.messages, view.members]);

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

  const others = view.members.filter((member) => member.userId !== viewerId);
  const lastOwn = [...messages]
    .reverse()
    .find((message) => message.senderId === viewerId && message.seq > 0);

  const receiptFor = (message: ChatMessageView) => {
    if (message.senderId !== viewerId || others.length === 0)
      return { receipt: null, seenByEveryone: false };
    const seen = others.filter(
      (member) => (reads.get(member.userId) ?? 0) >= message.seq,
    ).length;
    return {
      receipt:
        lastOwn?.id === message.id && seen > 0
          ? conversation.kind === "direct"
            ? strings.thread.seen
            : formatMessage(strings.thread.seenBy, { count: seen }, language)
          : null,
      seenByEveryone: seen === others.length,
    };
  };

  const report = (next: Reportable) => {
    setReportable(next);
    setReporting(true);
  };

  const reportMessage = (message: ChatMessageView) =>
    report({
      target: { kind: "message", messageId: message.id },
      title: reportStrings.report.messageTitle,
      quote: message.text,
    });

  const otherUserId = conversation.otherUserId;
  const otherName = view.display.name || strings.deletedAccount;
  const reportOtherLabel = formatMessage(
    reportStrings.report.open,
    { name: otherName },
    language,
  );

  const other = otherUserId ? { id: otherUserId, name: otherName } : null;
  const otherBlocked = otherUserId !== null && blocked.has(otherUserId);

  const isGroup = conversation.kind === "group";
  const isHidden = (senderId: string | null) =>
    isGroup && senderId !== null && blocked.has(senderId);

  const foldLabel = ({ senderId, flagged }: ChatMessageView) => {
    if (senderId === viewerId) return null;
    if (isHidden(senderId))
      return formatMessage(
        strings.thread.blockedMessage,
        { name: nameOf(senderId) },
        language,
      );
    return flagged ? strings.thread.flagged : null;
  };

  const quoteNote = ({ replyTo }: ChatMessageView) => {
    if (!replyTo || replyTo.senderId === viewerId) return null;
    if (isHidden(replyTo.senderId)) return strings.thread.blockedPreview;
    return replyTo.flagged ? strings.thread.flagged : null;
  };

  const blockItemFor = (senderId: string | null) => {
    const sender = senderId === null ? undefined : people.get(senderId);
    if (!isGroup || !sender || sender.userId === viewerId) return null;
    const person = { id: sender.userId, name: sender.name };
    const isBlocked = blocked.has(person.id);
    return {
      label: formatMessage(
        isBlocked ? blockStrings.unblock : blockStrings.block,
        { name: person.name },
        language,
      ),
      onSelect: () => {
        if (isBlocked) return unblock(person);
        setToBlock(person);
        setAsking(true);
      },
    };
  };

  const typingNames = typingUserIds
    .filter((userId) => userId !== viewerId && !blocked.has(userId))
    .map((userId) => nameOf(userId));

  const infoLabel =
    conversation.kind === "group" ? strings.info.open : strings.info.openDirect;

  const frozenAt = conversation.frozenAt;
  const locked =
    conversation.announcementOnly && conversation.me.role !== "owner";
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

        <Link
          href={infoPanel.openHref}
          scroll={false}
          replace
          aria-label={infoLabel}
          title={infoLabel}
          className="-mr-2 grid size-9 place-items-center rounded-full text-ink-soft hover:bg-canvas-deep hover:text-ink"
        >
          <Info className="size-5" />
        </Link>
      </header>

      {conversation.kind === "group" ? (
        <ConversationInfo
          conversation={conversation}
          members={view.members}
          management={view.management}
          viewerId={viewerId}
          home={home}
          strings={strings}
          language={language}
        />
      ) : (
        <DirectInfo
          conversation={conversation}
          name={otherName}
          reportLabel={reportOtherLabel}
          onReport={
            otherUserId
              ? () =>
                  report({
                    target: {
                      kind: "person",
                      subject: { kind: "user", id: otherUserId },
                    },
                    title: reportOtherLabel,
                  })
              : null
          }
          person={other}
          blocked={otherBlocked}
          strings={strings}
          blockStrings={blockStrings}
          language={language}
        />
      )}

      {reportable ? (
        <ReportDrawer
          open={reporting}
          onOpenChange={setReporting}
          reportable={reportable}
          strings={reportStrings}
        />
      ) : null}
      {toBlock ? (
        <BlockDialog
          person={toBlock}
          open={asking}
          onClose={() => setAsking(false)}
          strings={blockStrings}
          language={language}
        />
      ) : null}
      <DeleteMessageDialog
        messageId={deletingId}
        onClose={() => setDeletingId(null)}
        strings={strings}
      />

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
                const folded = foldLabel(message);
                const row = (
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
                      message.replyTo ? nameOf(message.replyTo.senderId) : null
                    }
                    replyNote={quoteNote(message)}
                    block={blockItemFor(message.senderId)}
                    onReply={setReplyTo}
                    onReport={reportMessage}
                    onDelete={(message) => setDeletingId(message.id)}
                    onRetry={(failedMessage) =>
                      void resendChatMessage(failedMessage, viewerId)
                    }
                    strings={strings}
                    notation={notation}
                  />
                );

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

                    {folded ? (
                      <CollapsedMessage
                        label={folded}
                        show={strings.thread.foldedShow}
                        report={
                          isHidden(message.senderId)
                            ? null
                            : {
                                label: strings.message.report,
                                onSelect: () => reportMessage(message),
                              }
                        }
                      >
                        {row}
                      </CollapsedMessage>
                    ) : (
                      row
                    )}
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
      ) : other && otherBlocked ? (
        <BlockedNotice
          person={other}
          strings={blockStrings}
          language={language}
        />
      ) : (
        <ChatComposer
          key={conversationId}
          conversationId={conversationId}
          senderId={viewerId}
          replyTo={replyTo}
          replyName={replyTo ? nameOf(replyTo.senderId) : null}
          onReplyChange={setReplyTo}
          disabled={frozenAt !== null}
          strings={strings.composer}
          flaggedStrings={strings.flagged}
          markdown={markdown}
          errors={strings.errors}
          language={language}
        />
      )}
    </div>
  );
}
