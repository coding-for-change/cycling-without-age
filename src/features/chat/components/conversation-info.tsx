"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, LogOut, UserMinus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { AppDrawer } from "@/components/app-drawer";
import { ConfirmButton } from "@/components/confirm-button";
import { InlineField } from "@/components/inline-field";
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
import { formatMessage } from "@/lib/i18n/format";
import { haptics } from "@/lib/native/haptics";
import {
  addGroupMembersAction,
  leaveGroupAction,
  removeGroupMemberAction,
  renameGroupAction,
  setAnnouncementOnlyAction,
  setMuteAction,
  type GroupInfoError,
  type PeopleSearchError,
  type PersonSuggestion,
} from "../actions";
import { GROUP_ANNOUNCEMENT_THRESHOLD, MUTE_FOREVER } from "../schemas";
import { ChatAvatar } from "./chat-avatar";
import { patchConversation, removeConversation } from "./chat-store";
import {
  GroupMemberPicker,
  useGroupRoster,
  type GroupRoster,
} from "./group-member-picker";
import type { ChatStrings } from "./strings";
import type { ConversationSummary } from "../schemas";
import type { ConversationMemberView } from "./types";

export const INFO_PARAM = "info";

type MutePreset = "8h" | "1w" | "forever";
const MUTE_PRESETS: MutePreset[] = ["8h", "1w", "forever"];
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
  viewerId,
  home,
  strings,
  language,
}: {
  conversation: ConversationSummary;
  members: ConversationMemberView[];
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
        <NameSection
          conversation={conversation}
          owner={owner}
          strings={strings}
        />
        <MembersSection
          conversation={conversation}
          roster={roster}
          members={members}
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
            strings={strings}
          />
        ) : null}
        <MuteSection
          conversation={conversation}
          strings={strings}
          language={language}
        />
        {conversation.origin === "ride" ? null : (
          <ConfirmButton
            icon={<LogOut aria-hidden />}
            label={info.leave}
            title={info.leaveTitle}
            body={info.leaveBody}
            confirm={info.leaveConfirm}
            cancel={info.cancel}
            destructive
            done={info.leave}
            errors={{ generic: strings.errors.generic }}
            action={() => leaveGroupAction({ conversationId: conversation.id })}
            onDone={() => {
              removeConversation(conversation.id);
              router.push(`${home}/chat`);
            }}
            className="self-start"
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

const groupErrors = (strings: ChatStrings) => ({
  generic: strings.errors.generic,
  notOwner: strings.info.notOwner,
  notAdmin: strings.info.notAdmin,
  notMember: strings.errors.notMember,
  tooMany: strings.info.tooMany,
  notReachable: strings.info.notReachable,
  aboveThreshold: strings.info.aboveThreshold,
  rateLimited: strings.errors.rateLimited,
});

const errorText = (strings: ChatStrings, error: GroupInfoError) =>
  groupErrors(strings)[error] ?? strings.errors.generic;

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
        maxLength={120}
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

function MembersSection({
  conversation,
  roster,
  members,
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
  viewerId: string;
  owner: boolean;
  adding: boolean;
  onAdding: (adding: boolean) => void;
  strings: ChatStrings;
  language: string;
  onChanged: () => void;
}) {
  const info = strings.info;
  const hidden = conversation.memberCount - members.length;

  const sorted = [...members].sort((a, b) =>
    a.userId === viewerId
      ? -1
      : b.userId === viewerId
        ? 1
        : a.name.localeCompare(b.name),
  );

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
          memberIds={members.map((member) => member.userId)}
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
              {member.role === "owner" ? (
                <span className="truncate text-2sm text-ink-soft">
                  {info.owner}
                </span>
              ) : null}
            </span>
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
                errors={groupErrors(strings)}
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
      {hidden > 0 ? (
        <p className="text-2sm text-ink-soft">
          {formatMessage(info.more, { count: hidden }, language)}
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
        toast.error(errorText(strings, result.error));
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
  strings,
}: {
  conversation: ConversationSummary;
  strings: ChatStrings;
}) {
  const info = strings.info;
  const [pending, startTransition] = useTransition();
  const crowded = conversation.memberCount > GROUP_ANNOUNCEMENT_THRESHOLD;

  const setAnnouncement = (on: boolean) =>
    startTransition(async () => {
      const result = await setAnnouncementOnlyAction({
        conversationId: conversation.id,
        on,
      });
      if (!result.ok) {
        haptics.error();
        toast.error(errorText(strings, result.error));
        return;
      }
      haptics.success();
      patchConversation(conversation.id, { announcementOnly: on });
    });

  return (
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
