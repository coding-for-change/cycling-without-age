"use client";

import { useCallback, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AppDrawer, submitOnCmdEnter } from "@/components/app-drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDrawerParam } from "@/hooks/use-drawer-param";
import type { ChapterRole } from "@/lib/access";
import { haptics } from "@/lib/native/haptics";
import { formatMessage } from "@/lib/i18n/format";
import {
  createGroupChatAction,
  startDirectChatAction,
  type CreateGroupChatError,
  type PeopleSearchError,
  type PersonSuggestion,
  type StartDirectChatError,
} from "../actions";
import { GROUP_ANNOUNCEMENT_THRESHOLD, GROUP_TITLE_MAX } from "../schemas";
import { ChatAvatar } from "./chat-avatar";
import {
  GroupMemberPicker,
  roleHolders,
  useGroupRoster,
} from "./group-member-picker";
import { PeopleSearch } from "./people-search";
import type { ChatErrorStrings, ChatNewChatStrings } from "./strings";

export function NewChatDrawer({
  home,
  chapters,
  strings,
  errors,
  language,
}: {
  home: string;
  chapters: { id: string; name: string }[];
  strings: ChatNewChatStrings;
  errors: ChatErrorStrings;
  language: string;
}) {
  const router = useRouter();
  const { creating, close } = useDrawerParam();
  const [pending, startTransition] = useTransition();

  const [selected, setSelected] = useState<PersonSuggestion | null>(null);
  const [chapterId, setChapterId] = useState(chapters[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [members, setMembers] = useState<PersonSuggestion[]>([]);
  const [tab, setTab] = useState("person");
  const [followsRole, setFollowsRole] = useState<ChapterRole | null>(null);
  const [announcementOnly, setAnnouncementOnly] = useState(false);
  const roster = useGroupRoster(chapterId, creating && tab === "group");
  const viaRole = roleHolders(roster, followsRole);
  const viaRoleIds = new Set(viaRole.map((person) => person.userId));
  const extras = members.filter((entry) => !viaRoleIds.has(entry.userId));

  const startMessage = (error: StartDirectChatError) =>
    error === "notFound"
      ? strings.notFound
      : error === "notReachable"
        ? strings.notReachable
        : error === "self"
          ? strings.self
          : error === "unavailable"
            ? strings.unavailable
            : error === "rateLimited"
              ? errors.rateLimited
              : errors.generic;

  const groupMessage = (error: CreateGroupChatError) =>
    error === "notReachable"
      ? strings.notReachable
      : error === "notAllowed"
        ? strings.notAllowed
        : error === "rolesAdminOnly"
          ? strings.rolesAdminOnly
          : error === "tooFew"
            ? strings.tooFew
            : error === "tooMany"
              ? strings.tooMany
              : error === "flaggedWord"
                ? errors.flaggedWord
                : error === "unavailable"
                  ? strings.unavailable
                  : error === "rateLimited"
                    ? errors.rateLimited
                    : strings.generic;

  const onSearchError = useCallback(
    (error: PeopleSearchError) =>
      toast.error(
        error === "rateLimited" ? errors.rateLimited : errors.generic,
      ),
    [errors.rateLimited, errors.generic],
  );

  const reset = () => {
    setSelected(null);
    setMembers([]);
    setTitle("");
    setFollowsRole(null);
    setAnnouncementOnly(false);
  };

  const onOpenChange = (open: boolean) => {
    if (open) return;
    reset();
    close();
  };

  const changeChapter = (next: string) => {
    setChapterId(next);
    setMembers([]);
    setFollowsRole(null);
  };

  const startDirect = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    startTransition(async () => {
      const result = await startDirectChatAction({ userId: selected.userId });
      if (!result.ok) {
        haptics.error();
        toast.error(startMessage(result.error));
        return;
      }
      haptics.success();
      reset();
      close();
      router.push(`${home}/chat/${result.conversationId}`);
    });
  };

  const createGroup = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await createGroupChatAction({
        title: title.trim(),
        chapterId,
        memberUserIds: extras.map((entry) => entry.userId),
        followsRole,
        announcementOnly: announcementOnly || crowded,
      });
      if (!result.ok) {
        haptics.error();
        toast.error(groupMessage(result.error));
        return;
      }
      haptics.success();
      reset();
      close();
      router.push(`${home}/chat/${result.conversationId}`);
    });
  };

  const headcount = viaRole.length + extras.length + 1;
  const crowded = headcount > GROUP_ANNOUNCEMENT_THRESHOLD;
  const missing =
    title.trim().length === 0
      ? strings.titleMissing
      : followsRole === null && extras.length === 0
        ? strings.tooFew
        : null;
  const searchStrings = {
    searching: strings.searching,
    noMatches: strings.noMatches,
  };

  return (
    <AppDrawer
      open={creating}
      onOpenChange={onOpenChange}
      title={strings.title}
    >
      <Tabs
        value={tab}
        onValueChange={setTab}
      >
        <TabsList className="w-full">
          <TabsTrigger value="person">{strings.person}</TabsTrigger>
          {chapters.length > 0 ? (
            <TabsTrigger value="group">{strings.group}</TabsTrigger>
          ) : null}
        </TabsList>

        <TabsContent
          value="person"
          className="pt-4"
        >
          <form
            onSubmit={startDirect}
            onKeyDown={submitOnCmdEnter}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="chat-person">{strings.searchLabel}</Label>
              {selected ? (
                <div className="flex items-center gap-3 rounded-lg bg-canvas-deep py-2 pr-2 pl-3">
                  <ChatAvatar svg={selected.avatarSvg} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">
                      {selected.name}
                    </span>
                    {selected.subtitle ? (
                      <span className="truncate text-2sm text-ink-soft">
                        {selected.subtitle}
                      </span>
                    ) : null}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelected(null)}
                  >
                    {strings.change}
                  </Button>
                </div>
              ) : (
                <PeopleSearch
                  id="chat-person"
                  placeholder={strings.searchPlaceholder}
                  strings={searchStrings}
                  onPick={setSelected}
                  onError={onSearchError}
                />
              )}
            </div>

            <Button
              type="submit"
              variant="brand"
              disabled={pending || !selected}
            >
              {pending ? <Loader2 className="animate-spin" /> : null}
              {strings.startChat}
            </Button>
          </form>
        </TabsContent>

        <TabsContent
          value="group"
          className="pt-4"
        >
          <form
            onSubmit={createGroup}
            onKeyDown={submitOnCmdEnter}
            className="flex flex-col gap-4"
          >
            {chapters.length > 1 ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="chat-group-chapter">{strings.chapter}</Label>
                <Select
                  value={chapterId}
                  onValueChange={changeChapter}
                >
                  <SelectTrigger id="chat-group-chapter">
                    <SelectValue placeholder={strings.chapter} />
                  </SelectTrigger>
                  <SelectContent>
                    {chapters.map((chapter) => (
                      <SelectItem
                        key={chapter.id}
                        value={chapter.id}
                      >
                        {chapter.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="chat-group-title">{strings.groupTitle}</Label>
              <Input
                id="chat-group-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={strings.groupTitlePlaceholder}
                maxLength={GROUP_TITLE_MAX}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="chat-group-member">{strings.addPeople}</Label>
              <GroupMemberPicker
                id="chat-group-member"
                roster={roster}
                followsRole={followsRole}
                onFollowsRoleChange={
                  roster.state === "ready" && roster.tiesRoles
                    ? setFollowsRole
                    : undefined
                }
                members={extras}
                onChange={setMembers}
                strings={strings}
                onSearchError={onSearchError}
              />
            </div>

            <p className="text-2sm text-ink-soft">
              {formatMessage(strings.people, { count: headcount }, language)}
            </p>

            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line px-3 py-3">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm font-medium text-ink">
                  {strings.announcementLabel}
                </span>
                <span className="text-2sm text-ink-soft">
                  {crowded
                    ? strings.announcementHint
                    : strings.announcementBody}
                </span>
              </span>
              <Switch
                checked={announcementOnly || crowded}
                disabled={crowded}
                onCheckedChange={setAnnouncementOnly}
              />
            </label>

            <Button
              type="submit"
              variant="brand"
              disabled={pending || !chapterId || missing !== null}
            >
              {pending ? <Loader2 className="animate-spin" /> : null}
              {strings.createGroup}
            </Button>
            {missing ? (
              <p className="text-center text-2sm text-ink-soft">{missing}</p>
            ) : null}
          </form>
        </TabsContent>
      </Tabs>
    </AppDrawer>
  );
}
