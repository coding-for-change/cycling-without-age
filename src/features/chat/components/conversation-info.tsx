"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Loader2,
  LogOut,
  ShieldMinus,
  ShieldPlus,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { AppDrawer } from "@/components/app-drawer";
import { ConfirmButton } from "@/components/confirm-button";
import { InlineField } from "@/components/inline-field";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ReasonButton } from "@/components/reason-button";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useDrawerParam } from "@/hooks/use-drawer-param";
import type { ChapterRole } from "@/lib/access";
import { formatMessage } from "@/lib/i18n/format";
import { haptics } from "@/lib/native/haptics";
import {
  addGroupMembersAction,
  leaveGroupAction,
  loadGroupMembersAction,
  removeGroupMemberAction,
  renameGroupAction,
  setAnnouncementOnlyAction,
  setGroupManagerAction,
  setGroupRoleAction,
  takeOverGroupAction,
  setMuteAction,
  type GroupInfoError,
  type PeopleSearchError,
  type PersonSuggestion,
} from "../actions";
import {
  GROUP_ANNOUNCEMENT_THRESHOLD,
  GROUP_MAX_MANAGERS,
  GROUP_TITLE_MAX,
  MUTE_FOREVER,
  MUTE_PRESETS,
  type MutePreset,
} from "../schemas";
import { followsHints } from "./group-picks";
import { RoleModeToggle } from "./role-mode-toggle";
import { ChatAvatar } from "./chat-avatar";
import {
  beginLeave,
  endLeave,
  patchConversation,
  removeConversation,
} from "./chat-store";
import {
  GroupMemberPicker,
  useGroupRoster,
  type GroupRoster,
} from "./group-member-picker";
import type { ChatStrings } from "./strings";
import type { ConversationSummary } from "../schemas";
import type {
  ConversationMemberView,
  GroupManagement,
  GroupSuccessor,
} from "./types";

export const INFO_PARAM = "info";

const NOT_MUTED = "on";

export function useInfoParam() {
  const searchParams = useSearchParams();
  const { go, withParam } = useDrawerParam();
  return {
    open: searchParams.get(INFO_PARAM) === "1",
    openHref: withParam(INFO_PARAM, "1"),
    close: () =>
      go((params) => {
        params.delete(INFO_PARAM);
      }),
  };
}

export function ConversationInfo({
  conversation,
  members,
  memberIds,
  successors,
  management,
  viewerId,
  home,
  strings,
  language,
}: {
  conversation: ConversationSummary;
  members: ConversationMemberView[];
  memberIds: string[];
  successors: GroupSuccessor[];
  management: GroupManagement | null;
  viewerId: string;
  home: string;
  strings: ChatStrings;
  language: string;
}) {
  const router = useRouter();
  const { open, close } = useInfoParam();
  const [adding, setAdding] = useState(false);
  const info = strings.info;
  const owner =
    conversation.me.role === "owner" && conversation.origin === "manual";
  const roster = useGroupRoster(conversation.chapterId ?? "", open && owner);

  return (
    <AppDrawer
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      title={info.title}
      description={formatMessage(
        info.members,
        { count: conversation.memberCount },
        language,
      )}
    >
      <div className="flex flex-col gap-6">
        {management && !management.managed ? (
          <Unmanaged
            conversation={conversation}
            mayTakeOver={management.mayTakeOver}
            strings={strings}
            language={language}
            onTaken={() => router.refresh()}
          />
        ) : null}
        <NameSection
          conversation={conversation}
          owner={owner}
          strings={strings}
        />
        <MembersSection
          conversation={conversation}
          roster={roster}
          members={members}
          memberIds={memberIds}
          viewerId={viewerId}
          owner={owner}
          adding={adding}
          onAdding={setAdding}
          strings={strings}
          language={language}
          onChanged={() => router.refresh()}
        />
        {owner ? (
          <SettingsSection
            conversation={conversation}
            memberIds={memberIds}
            viewerId={viewerId}
            language={language}
            roster={roster}
            strings={strings}
            onChanged={() => router.refresh()}
          />
        ) : null}
        <MuteSection
          conversation={conversation}
          strings={strings}
          language={language}
        />
        {conversation.origin === "ride" ? null : (
          <LeaveGroup
            conversation={conversation}
            members={members}
            successors={successors}
            viewerId={viewerId}
            strings={strings}
            language={language}
            onAddFirst={() => setAdding(true)}
            onLeft={() => {
              removeConversation(conversation.id);
              router.push(`${home}/chat`);
            }}
          />
        )}
      </div>
    </AppDrawer>
  );
}

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h3 className="text-2sm font-medium text-ink-soft">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

const groupErrors = (strings: ChatStrings, language: string) => ({
  generic: strings.errors.generic,
  notOwner: strings.info.notOwner,
  notAdmin: strings.info.notAdmin,
  notMember: strings.errors.notMember,
  tooMany: strings.info.tooMany,
  tooManyManagers: formatMessage(
    strings.info.tooManyManagers,
    { max: GROUP_MAX_MANAGERS },
    language,
  ),
  lastManager: strings.info.lastManager,
  notEligible: strings.info.notEligible,
  noSuccessor: strings.info.noSuccessor,
  stillManaged: strings.info.stillManaged,
  notReachable: strings.info.notReachable,
  aboveThreshold: strings.info.aboveThreshold,
  rateLimited: strings.errors.rateLimited,
});

const errorText = (
  strings: ChatStrings,
  language: string,
  error: GroupInfoError,
) => groupErrors(strings, language)[error] ?? strings.errors.generic;

const report = (
  result: { ok: true } | { ok: false; error: GroupInfoError },
  strings: ChatStrings,
  language: string,
  done: string,
) => {
  if (!result.ok) {
    haptics.error();
    toast.error(errorText(strings, language, result.error));
    return false;
  }
  haptics.success();
  toast.success(done);
  return true;
};

function NameSection({
  conversation,
  owner,
  strings,
}: {
  conversation: ConversationSummary;
  owner: boolean;
  strings: ChatStrings;
}) {
  const info = strings.info;
  if (!owner)
    return (
      <Section title={info.name}>
        <p className="text-sm text-ink">{conversation.title}</p>
      </Section>
    );

  return (
    <Section title={info.name}>
      <InlineField
        value={conversation.title}
        label={info.name}
        placeholder={info.name}
        maxLength={GROUP_TITLE_MAX}
        required
        validate={(next) => next.trim().length > 0}
        undoable={false}
        labels={{
          edit: info.edit,
          saved: info.nameSaved,
          invalid: info.invalid,
          errors: {
            generic: strings.errors.generic,
            notOwner: info.notOwner,
            rateLimited: strings.errors.rateLimited,
          },
        }}
        onSave={async (next) => {
          const result = await renameGroupAction({
            conversationId: conversation.id,
            title: next ?? "",
          });
          if (result.ok)
            patchConversation(conversation.id, { title: result.title });
          return result;
        }}
      />
    </Section>
  );
}

const rankOf = (member: ConversationMemberView, viewerId: string) =>
  member.userId === viewerId
    ? 0
    : member.role === "owner"
      ? 1
      : member.canManage
        ? 2
        : 3;

const byRankThenName =
  (viewerId: string) =>
  (a: ConversationMemberView, b: ConversationMemberView) =>
    rankOf(a, viewerId) - rankOf(b, viewerId) || a.name.localeCompare(b.name);

const MEMBERS_PREVIEW = 50;

function useAllMembers(
  conversationId: string,
  members: ConversationMemberView[],
  memberCount: number,
  onError: () => void,
) {
  const [expanded, setExpanded] = useState(false);
  const [more, setMore] = useState<ConversationMemberView[]>([]);
  const [loading, startLoading] = useTransition();

  const fetchRest = useCallback(
    async (offset: number) => {
      const rest: ConversationMemberView[] = [];
      for (;;) {
        const result = await loadGroupMembersAction({
          conversationId,
          offset: offset + rest.length,
        });
        if (!result.ok) {
          onError();
          return null;
        }
        rest.push(...result.members);
        if (result.members.length === 0 || offset + rest.length >= result.total)
          return rest;
      }
    },
    [conversationId, onError],
  );

  const incomplete = members.length < memberCount;
  useEffect(() => {
    if (!expanded || !incomplete) return;
    startLoading(async () => {
      const everyone = await fetchRest(0);
      if (everyone) setMore(everyone);
      else setExpanded(false);
    });
  }, [expanded, incomplete, members, fetchRest]);

  const shownIds = new Set(members.map((member) => member.userId));
  return {
    expanded,
    more:
      expanded && incomplete
        ? more.filter((member) => !shownIds.has(member.userId))
        : [],
    loading,
    showAll: () => setExpanded(true),
  };
}

function MembersSection({
  conversation,
  roster,
  members,
  memberIds,
  viewerId,
  owner,
  adding,
  onAdding: setAdding,
  strings,
  language,
  onChanged,
}: {
  conversation: ConversationSummary;
  roster: GroupRoster;
  members: ConversationMemberView[];
  memberIds: string[];
  viewerId: string;
  owner: boolean;
  adding: boolean;
  onAdding: (adding: boolean) => void;
  strings: ChatStrings;
  language: string;
  onChanged: () => void;
}) {
  const info = strings.info;
  const [pending, startTransition] = useTransition();
  const onLoadError = useCallback(
    () => toast.error(strings.errors.generic),
    [strings.errors.generic],
  );
  const { expanded, more, loading, showAll } = useAllMembers(
    conversation.id,
    members,
    conversation.memberCount,
    onLoadError,
  );
  const managers = members.filter((member) => member.role === "owner").length;
  const full = managers >= GROUP_MAX_MANAGERS;

  const toggleManager = (member: ConversationMemberView) =>
    startTransition(async () => {
      const manager = member.role !== "owner";
      const result = await setGroupManagerAction({
        conversationId: conversation.id,
        memberUserId: member.userId,
        manager,
      });
      const done = formatMessage(
        manager ? info.managerAdded : info.managerRemoved,
        { name: member.name },
        language,
      );
      if (report(result, strings, language, done)) onChanged();
    });
  const everyone = [...members, ...more].sort(byRankThenName(viewerId));
  const sorted = expanded ? everyone : everyone.slice(0, MEMBERS_PREVIEW);
  const hidden = expanded
    ? conversation.memberCount - everyone.length
    : conversation.memberCount - sorted.length;

  return (
    <Section
      title={formatMessage(
        info.members,
        { count: conversation.memberCount },
        language,
      )}
      action={
        owner && !adding ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setAdding(true)}
          >
            <UserPlus aria-hidden />
            {info.addPeople}
          </Button>
        ) : null
      }
    >
      {adding ? (
        <AddMembers
          conversation={conversation}
          roster={roster}
          memberIds={memberIds}
          strings={strings}
          language={language}
          onDone={() => {
            setAdding(false);
            onChanged();
          }}
        />
      ) : null}

      <ul className="flex flex-col">
        {sorted.map((member) => (
          <li
            key={member.userId}
            className="flex min-h-12 items-center gap-3 py-1"
          >
            <ChatAvatar
              svg={member.avatarSvg}
              photoUrl={member.photoUrl}
              online={member.online}
              size="sm"
            />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm text-ink">
                {member.userId === viewerId
                  ? info.you
                  : member.name || strings.deletedAccount}
              </span>
              {member.role === "owner" || member.viaRole ? (
                <span className="truncate text-2sm text-ink-soft">
                  {member.role === "owner" ? info.owner : info.viaRole}
                </span>
              ) : null}
            </span>
            {owner &&
            member.userId !== viewerId &&
            (member.canManage || member.role === "owner") ? (
              <ReasonButton
                variant="ghost"
                size="icon"
                disabled={pending}
                reason={
                  member.role !== "owner" && full
                    ? formatMessage(
                        info.tooManyManagers,
                        { max: GROUP_MAX_MANAGERS },
                        language,
                      )
                    : null
                }
                onClick={() => toggleManager(member)}
                aria-label={formatMessage(
                  member.role === "owner"
                    ? info.unmakeManager
                    : info.makeManager,
                  { name: member.name },
                  language,
                )}
                title={formatMessage(
                  member.role === "owner"
                    ? info.unmakeManager
                    : info.makeManager,
                  { name: member.name },
                  language,
                )}
                className="text-ink-soft hover:text-ink"
              >
                {member.role === "owner" ? (
                  <ShieldMinus aria-hidden />
                ) : (
                  <ShieldPlus aria-hidden />
                )}
              </ReasonButton>
            ) : null}
            {owner && member.userId !== viewerId ? (
              <ConfirmButton
                icon={<UserMinus aria-hidden />}
                label={formatMessage(
                  info.remove,
                  { name: member.name },
                  language,
                )}
                title={formatMessage(
                  info.removeTitle,
                  { name: member.name },
                  language,
                )}
                body={info.removeBody}
                confirm={info.removeConfirm}
                cancel={info.cancel}
                destructive
                variant="ghost"
                iconOnly
                done={formatMessage(
                  info.removed,
                  { name: member.name },
                  language,
                )}
                errors={groupErrors(strings, language)}
                action={() =>
                  removeGroupMemberAction({
                    conversationId: conversation.id,
                    memberUserId: member.userId,
                  })
                }
                onDone={onChanged}
              />
            ) : null}
          </li>
        ))}
      </ul>
      {expanded && loading ? (
        <p className="flex items-center gap-2 text-2sm text-ink-soft">
          <Loader2
            className="size-4 animate-spin"
            aria-hidden
          />
          {formatMessage(info.loadingMembers, { count: hidden }, language)}
        </p>
      ) : !expanded && hidden > 0 ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={showAll}
          className="self-start"
        >
          {formatMessage(info.showAll, { count: hidden }, language)}
        </Button>
      ) : null}
      {owner ? (
        <p className="text-2sm text-ink-soft">
          {formatMessage(
            info.managersHint,
            { max: GROUP_MAX_MANAGERS },
            language,
          )}
        </p>
      ) : null}
    </Section>
  );
}

function AddMembers({
  conversation,
  roster,
  memberIds,
  strings,
  language,
  onDone,
}: {
  conversation: ConversationSummary;
  roster: GroupRoster;
  memberIds: string[];
  strings: ChatStrings;
  language: string;
  onDone: () => void;
}) {
  const info = strings.info;
  const [picked, setPicked] = useState<PersonSuggestion[]>([]);
  const [pending, startTransition] = useTransition();
  const fresh = picked.filter((person) => !memberIds.includes(person.userId));

  const onSearchError = useCallback(
    (error: PeopleSearchError) =>
      toast.error(
        error === "rateLimited"
          ? strings.errors.rateLimited
          : strings.errors.generic,
      ),
    [strings.errors.rateLimited, strings.errors.generic],
  );

  const add = () =>
    startTransition(async () => {
      const result = await addGroupMembersAction({
        conversationId: conversation.id,
        memberUserIds: fresh.map((person) => person.userId),
      });
      if (!result.ok) {
        haptics.error();
        toast.error(errorText(strings, language, result.error));
        return;
      }
      haptics.success();
      toast.success(
        formatMessage(info.added, { count: result.added }, language),
      );
      onDone();
    });

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line p-3">
      <GroupMemberPicker
        id="chat-info-add"
        roster={roster}
        lockedUserIds={memberIds}
        members={fresh}
        onChange={setPicked}
        strings={strings.newChat}
        onSearchError={onSearchError}
      />
      <div className="flex justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={onDone}
          disabled={pending}
        >
          {info.cancel}
        </Button>
        <Button
          variant="brand"
          size="sm"
          onClick={add}
          disabled={pending || fresh.length === 0}
        >
          {pending ? <Loader2 className="animate-spin" /> : null}
          {formatMessage(info.add, { count: fresh.length }, language)}
        </Button>
      </div>
    </div>
  );
}

function SettingsSection({
  conversation,
  memberIds,
  viewerId,
  language,
  roster,
  strings,
  onChanged,
}: {
  conversation: ConversationSummary;
  memberIds: string[];
  viewerId: string;
  language: string;
  roster: GroupRoster;
  strings: ChatStrings;
  onChanged: () => void;
}) {
  const info = strings.info;
  const [pending, startTransition] = useTransition();
  const followsRole = conversation.followsRole;
  const missing =
    followsRole && roster.state === "ready"
      ? roster.people.filter(
          (person) =>
            person.userId !== viewerId &&
            person.roles.includes(followsRole) &&
            !memberIds.includes(person.userId),
        )
      : [];

  const addBack = (person: { userId: string; name: string }) =>
    startTransition(async () => {
      const result = await addGroupMembersAction({
        conversationId: conversation.id,
        memberUserIds: [person.userId],
      });
      const done = formatMessage(
        info.addedOne,
        { name: person.name },
        language,
      );
      if (report(result, strings, language, done)) onChanged();
    });
  const canTie = roster.state === "ready" && roster.tiesRoles;
  const crowded = conversation.memberCount > GROUP_ANNOUNCEMENT_THRESHOLD;

  const followsHint = followsHints(strings.newChat);

  const setRole = (role: ChapterRole | null) =>
    startTransition(async () => {
      const result = await setGroupRoleAction({
        conversationId: conversation.id,
        role,
      });
      const done =
        role === conversation.followsRole
          ? formatMessage(
              info.refilled,
              { count: result.ok ? result.added : 0 },
              language,
            )
          : info.membershipSaved;
      if (!report(result, strings, language, done)) return;
      patchConversation(conversation.id, { followsRole: role });
      onChanged();
    });

  const setAnnouncement = (on: boolean) =>
    startTransition(async () => {
      const result = await setAnnouncementOnlyAction({
        conversationId: conversation.id,
        on,
      });
      if (!result.ok) {
        haptics.error();
        toast.error(errorText(strings, language, result.error));
        return;
      }
      haptics.success();
      patchConversation(conversation.id, { announcementOnly: on });
    });

  return (
    <>
      {canTie || conversation.followsRole !== null ? (
        <Section title={info.membership}>
          <RoleModeToggle
            value={conversation.followsRole}
            onChange={setRole}
            label={info.membership}
            strings={strings.newChat}
            disabled={pending || !canTie}
          />
          <p className="text-2sm text-ink-soft">
            {conversation.followsRole
              ? followsHint[conversation.followsRole]
              : info.unlinkHint}
          </p>
          {missing.length > 0 && followsRole ? (
            <div className="flex flex-col gap-2 rounded-lg bg-canvas-deep px-3 py-3">
              <p className="text-2sm text-ink">
                {formatMessage(
                  info.missing,
                  { count: missing.length },
                  language,
                )}
              </p>
              <ul className="flex max-h-64 flex-col overflow-y-auto overscroll-contain">
                {missing.map((person) => (
                  <li
                    key={person.userId}
                    className="flex min-h-11 items-center gap-3"
                  >
                    <ChatAvatar
                      svg={person.avatarSvg}
                      size="sm"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm text-ink">
                      {person.name}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() => addBack(person)}
                      aria-label={formatMessage(
                        info.addOneLabel,
                        { name: person.name },
                        language,
                      )}
                    >
                      <UserPlus aria-hidden />
                      {info.addOne}
                    </Button>
                  </li>
                ))}
              </ul>
              {missing.length > 1 && canTie ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => setRole(followsRole)}
                  className="self-start"
                >
                  {pending ? <Loader2 className="animate-spin" /> : null}
                  {info.refill}
                </Button>
              ) : null}
            </div>
          ) : null}
        </Section>
      ) : null}

      <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line px-3 py-3">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-medium text-ink">
            {info.announcement}
          </span>
          <span className="text-2sm text-ink-soft">
            {crowded ? info.aboveThreshold : info.announcementBody}
          </span>
        </span>
        <Switch
          checked={conversation.announcementOnly}
          disabled={pending || (crowded && conversation.announcementOnly)}
          onCheckedChange={setAnnouncement}
        />
      </label>
    </>
  );
}

function MuteSection({
  conversation,
  strings,
  language,
}: {
  conversation: ConversationSummary;
  strings: ChatStrings;
  language: string;
}) {
  const info = strings.info;
  const [pending, startTransition] = useTransition();
  const mutedUntil = conversation.me.mutedUntil;
  const active = mutedUntil !== null && new Date(mutedUntil) > new Date();

  const status = !active
    ? info.notMuted
    : mutedUntil === MUTE_FOREVER
      ? info.mutedForever
      : formatMessage(
          info.mutedUntil,
          {
            date: new Intl.DateTimeFormat(language, {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(new Date(mutedUntil)),
          },
          language,
        );

  const labels: Record<MutePreset, string> = {
    "8h": info.muteFor8h,
    "1w": info.muteFor1w,
    forever: info.muteForever,
  };

  const choose = (value: string) =>
    startTransition(async () => {
      const preset = value === NOT_MUTED ? null : (value as MutePreset);
      const result = await setMuteAction({
        conversationId: conversation.id,
        preset,
      });
      if (!result.ok) {
        haptics.error();
        toast.error(strings.errors.generic);
        return;
      }
      haptics.success();
      patchConversation(conversation.id, {
        me: { ...conversation.me, mutedUntil: result.mutedUntil },
      });
    });

  return (
    <Section title={info.notifications}>
      <Select
        value=""
        onValueChange={choose}
        disabled={pending}
      >
        <SelectTrigger aria-label={info.notifications}>
          <SelectValue placeholder={status} />
        </SelectTrigger>
        <SelectContent>
          {active ? (
            <SelectItem value={NOT_MUTED}>{info.unmute}</SelectItem>
          ) : null}
          {MUTE_PRESETS.map((preset) => (
            <SelectItem
              key={preset}
              value={preset}
            >
              {labels[preset]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Section>
  );
}

function LeaveGroup({
  conversation,
  members,
  successors,
  viewerId,
  strings,
  language,
  onAddFirst,
  onLeft,
}: {
  conversation: ConversationSummary;
  members: ConversationMemberView[];
  successors: GroupSuccessor[];
  viewerId: string;
  strings: ChatStrings;
  language: string;
  onAddFirst: () => void;
  onLeft: () => void;
}) {
  const info = strings.info;
  const [open, setOpen] = useState(false);
  const [successor, setSuccessor] = useState("");
  const [pending, startTransition] = useTransition();
  const lastManager =
    conversation.origin === "manual" &&
    conversation.me.role === "owner" &&
    conversation.memberCount > 1 &&
    !members.some(
      (member) => member.userId !== viewerId && member.role === "owner",
    );
  const handsOver = lastManager && successors.length > 0;
  const stuck = lastManager && successors.length === 0;
  const alone = conversation.memberCount <= 1;

  const leave = () => {
    haptics.tap();
    beginLeave(conversation.id);
    startTransition(async () => {
      try {
        const result = await leaveGroupAction({
          conversationId: conversation.id,
          successorUserId: handsOver ? successor : undefined,
        });
        if (!result.ok) {
          haptics.error();
          toast.error(errorText(strings, language, result.error));
          return;
        }
        haptics.success();
        setOpen(false);
        onLeft();
      } finally {
        endLeave(conversation.id);
      }
    });
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) setOpen(next);
      }}
    >
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="self-start text-red-ink hover:bg-red-tint hover:text-red-ink"
      >
        <LogOut aria-hidden />
        {info.leave}
      </Button>
      <AlertDialogContent aria-busy={pending}>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {alone
              ? info.lastPersonTitle
              : stuck
                ? info.noSuccessorTitle
                : handsOver
                  ? info.successorTitle
                  : info.leaveTitle}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-ink-soft">
            {alone
              ? info.lastPersonBody
              : stuck
                ? info.noSuccessor
                : handsOver
                  ? info.successorBody
                  : info.leaveBody}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {handsOver ? (
          <Select
            value={successor}
            onValueChange={setSuccessor}
          >
            <SelectTrigger
              aria-label={info.successorTitle}
              className="w-full"
            >
              <SelectValue placeholder={info.successorPlaceholder} />
            </SelectTrigger>
            <SelectContent>
              {successors.map((member) => (
                <SelectItem
                  key={member.userId}
                  value={member.userId}
                >
                  {member.name || strings.deletedAccount}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel
            disabled={pending}
            className="min-h-11 border-line"
          >
            {info.cancel}
          </AlertDialogCancel>
          {stuck ? (
            <Button
              variant="brand"
              onClick={() => {
                setOpen(false);
                onAddFirst();
              }}
              className="min-h-11"
            >
              <UserPlus aria-hidden />
              {info.addPeople}
            </Button>
          ) : (
            <Button
              variant="brand"
              disabled={pending || (handsOver && !successor)}
              onClick={leave}
              className="min-h-11"
            >
              {pending ? <Loader2 className="animate-spin" /> : null}
              {alone ? info.leaveAndDelete : info.leaveConfirm}
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Unmanaged({
  conversation,
  mayTakeOver,
  strings,
  language,
  onTaken,
}: {
  conversation: ConversationSummary;
  mayTakeOver: boolean;
  strings: ChatStrings;
  language: string;
  onTaken: () => void;
}) {
  const info = strings.info;
  const [pending, startTransition] = useTransition();

  const takeOver = () =>
    startTransition(async () => {
      const result = await takeOverGroupAction({
        conversationId: conversation.id,
      });
      if (!report(result, strings, language, info.tookOver)) return;
      patchConversation(conversation.id, {
        me: { ...conversation.me, role: "owner" },
      });
      onTaken();
    });

  return (
    <div className="flex flex-col items-start gap-2 rounded-lg bg-canvas-deep px-3 py-3">
      <p className="text-sm font-medium text-ink">{info.unmanaged}</p>
      {mayTakeOver ? (
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={takeOver}
        >
          {pending ? (
            <Loader2 className="animate-spin" />
          ) : (
            <ShieldPlus aria-hidden />
          )}
          {info.takeOver}
        </Button>
      ) : (
        <p className="text-2sm text-ink-soft">{info.unmanagedHint}</p>
      )}
    </div>
  );
}
