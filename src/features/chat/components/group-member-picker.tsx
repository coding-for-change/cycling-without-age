"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ChapterRole } from "@/lib/access";
import { cn } from "@/lib/utils";
import {
  listGroupCandidatesAction,
  type GroupCandidateView,
  type PeopleSearchError,
  type PersonSuggestion,
} from "../actions";
import { ChatAvatar } from "./chat-avatar";
import { PeopleSearch } from "./people-search";
import type { ChatNewChatStrings } from "./strings";

const ROLE_ORDER: ChapterRole[] = ["pilot", "admin", "passenger"];
const HAND_PICKED = "hand";

export type GroupRoster =
  | { state: "loading" }
  | { state: "ready"; people: GroupCandidateView[] }
  | { state: "search"; failed: boolean };

type Loaded = { chapterId: string; roster: GroupRoster };

export function useGroupRoster(
  chapterId: string,
  enabled: boolean,
): GroupRoster {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!chapterId || !enabled) return;
    let live = true;
    const settle = (roster: GroupRoster) => {
      if (live) setLoaded({ chapterId, roster });
    };
    listGroupCandidatesAction({ chapterId }).then(
      (result) =>
        settle(
          result.ok
            ? { state: "ready", people: result.people }
            : { state: "search", failed: result.error !== "notAdmin" },
        ),
      () => settle({ state: "search", failed: true }),
    );
    return () => {
      live = false;
    };
  }, [chapterId, enabled]);

  return loaded?.chapterId === chapterId ? loaded.roster : { state: "loading" };
}

export const roleHolders = (
  roster: GroupRoster,
  role: ChapterRole | null,
): GroupCandidateView[] =>
  role === null || roster.state !== "ready"
    ? []
    : roster.people.filter((person) => person.roles.includes(role));

export function GroupMemberPicker({
  id,
  roster,
  followsRole = null,
  onFollowsRoleChange,
  lockedUserIds = [],
  members,
  onChange,
  strings,
  onSearchError,
}: {
  id: string;
  roster: GroupRoster;
  followsRole?: ChapterRole | null;
  onFollowsRoleChange?: (role: ChapterRole | null) => void;
  lockedUserIds?: string[];
  members: PersonSuggestion[];
  onChange: (next: PersonSuggestion[]) => void;
  strings: ChatNewChatStrings;
  onSearchError: (error: PeopleSearchError) => void;
}) {
  if (roster.state === "loading") return <RosterSkeleton />;

  if (roster.state === "search")
    return (
      <SearchFallback
        id={id}
        failed={roster.failed}
        lockedUserIds={lockedUserIds}
        members={members}
        onChange={onChange}
        strings={strings}
        onSearchError={onSearchError}
      />
    );

  return (
    <RosterPicker
      id={id}
      people={roster.people}
      followsRole={followsRole}
      onFollowsRoleChange={onFollowsRoleChange}
      lockedUserIds={lockedUserIds}
      members={members}
      onChange={onChange}
      strings={strings}
    />
  );
}

function RosterPicker({
  id,
  people,
  followsRole,
  onFollowsRoleChange,
  lockedUserIds,
  members,
  onChange,
  strings,
}: {
  id: string;
  people: GroupCandidateView[];
  followsRole: ChapterRole | null;
  onFollowsRoleChange?: (role: ChapterRole | null) => void;
  lockedUserIds: string[];
  members: PersonSuggestion[];
  onChange: (next: PersonSuggestion[]) => void;
  strings: ChatNewChatStrings;
}) {
  const [filter, setFilter] = useState("");
  const chosen = useMemo(
    () => new Set(members.map((entry) => entry.userId)),
    [members],
  );

  const roleLabel: Record<ChapterRole, string> = {
    pilot: strings.pilot,
    admin: strings.admin,
    passenger: strings.passenger,
  };
  const groupLabel: Record<ChapterRole, string> = {
    pilot: strings.rolePilot,
    admin: strings.roleAdmin,
    passenger: strings.rolePassenger,
  };
  const followsHint: Record<ChapterRole, string> = {
    pilot: strings.followsPilotHint,
    admin: strings.followsAdminHint,
    passenger: strings.followsPassengerHint,
  };

  const byRole = (role: ChapterRole) =>
    people.filter((person) => person.roles.includes(role));
  const locked = new Set([
    ...lockedUserIds,
    ...(followsRole ? byRole(followsRole) : []).map((person) => person.userId),
  ]);

  const toggleAll = (everyone: GroupCandidateView[], on: boolean) => {
    const group = everyone.filter((person) => !locked.has(person.userId));
    const ids = new Set(group.map((person) => person.userId));
    onChange(
      on
        ? [
            ...members,
            ...group
              .filter((person) => !chosen.has(person.userId))
              .map(toSuggestion),
          ]
        : members.filter((entry) => !ids.has(entry.userId)),
    );
  };

  const toggleOne = (person: GroupCandidateView, on: boolean) =>
    onChange(
      on
        ? [...members, toSuggestion(person)]
        : members.filter((entry) => entry.userId !== person.userId),
    );

  const presets = [
    { key: "everyone", label: strings.everyone, group: people },
    ...ROLE_ORDER.map((role) => ({
      key: role,
      label: groupLabel[role],
      group: byRole(role),
    })),
  ].filter((preset) => preset.group.length > 0);

  const needle = filter.trim().toLocaleLowerCase();
  const visible = needle
    ? people.filter((person) =>
        person.name.toLocaleLowerCase().includes(needle),
      )
    : people;

  return (
    <div className="flex flex-col gap-3">
      {onFollowsRoleChange ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-2sm text-ink-soft">{strings.membersMode}</span>
          <ToggleGroup
            type="single"
            value={followsRole ?? HAND_PICKED}
            onValueChange={(next) => {
              if (!next) return;
              onFollowsRoleChange(
                next === HAND_PICKED ? null : (next as ChapterRole),
              );
            }}
            aria-label={strings.membersMode}
            spacing={0.5}
            className="grid w-full auto-cols-fr grid-flow-col rounded-lg bg-canvas-deep p-0.5"
          >
            {[
              { value: HAND_PICKED, label: strings.handPicked },
              ...ROLE_ORDER.map((role) => ({
                value: role,
                label: groupLabel[role],
              })),
            ].map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="h-9 min-w-0 rounded-md px-2 text-xs font-medium text-ink-soft transition-[background-color,color,box-shadow] hover:bg-transparent hover:text-ink focus-visible:ring-2 focus-visible:ring-ink data-[state=on]:bg-canvas data-[state=on]:text-ink data-[state=on]:shadow-xs"
              >
                <span className="truncate">{option.label}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {followsRole ? (
            <p className="rounded-lg bg-mint-tint px-3 py-2 text-2sm text-ink">
              {followsHint[followsRole]}
            </p>
          ) : null}
        </div>
      ) : null}

      {people.length === 0 ? (
        <p className="rounded-lg border border-line px-3 py-3 text-2sm text-ink-soft">
          {strings.rosterEmpty}
        </p>
      ) : (
        <>
          {followsRole ? (
            <span className="text-2sm text-ink-soft">{strings.alsoAdd}</span>
          ) : (
            <div className="flex flex-col gap-1.5">
              <span className="text-2sm text-ink-soft">{strings.quickAdd}</span>
              <div className="flex flex-wrap gap-2">
                {presets.map(({ key, label, group }) => {
                  const pressed = group.every(
                    (person) =>
                      chosen.has(person.userId) || locked.has(person.userId),
                  );
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={pressed}
                      onClick={() => toggleAll(group, !pressed)}
                      className={cn(
                        "flex h-8 items-center gap-1.5 rounded-full border px-3 text-2sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                        pressed
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-line bg-canvas text-ink hover:bg-canvas-deep",
                      )}
                    >
                      {label}
                      <span
                        className={cn(
                          "tabular-nums",
                          pressed ? "opacity-80" : "text-ink-soft",
                        )}
                      >
                        {group.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="overflow-hidden rounded-lg border border-line bg-canvas">
            <div className="flex items-center gap-2 border-b border-line px-3">
              <Search
                aria-hidden
                className="size-4 shrink-0 text-ink-soft"
              />
              <input
                id={id}
                type="search"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder={strings.filterPlaceholder}
                autoComplete="off"
                className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-soft"
              />
            </div>
            {visible.length === 0 ? (
              <p className="px-3 py-3 text-2sm text-ink-soft">
                {strings.noMatches}
              </p>
            ) : (
              <ul className="max-h-64 overflow-y-auto overscroll-contain py-1">
                {visible.map((person) => {
                  const fixed = locked.has(person.userId);
                  const checked = fixed || chosen.has(person.userId);
                  return (
                    <li key={person.userId}>
                      <label
                        className={cn(
                          "flex items-center gap-3 px-3 py-2",
                          fixed
                            ? "cursor-default"
                            : "cursor-pointer hover:bg-canvas-deep",
                        )}
                      >
                        <Checkbox
                          checked={checked}
                          disabled={fixed}
                          onCheckedChange={(next) =>
                            toggleOne(person, next === true)
                          }
                        />
                        <ChatAvatar
                          svg={person.avatarSvg}
                          size="sm"
                        />
                        <span className="min-w-0 flex-1 truncate text-sm">
                          {person.name}
                        </span>
                        <span className="max-w-40 truncate text-2sm text-ink-soft">
                          {ROLE_ORDER.filter((role) =>
                            person.roles.includes(role),
                          )
                            .map((role) => roleLabel[role])
                            .join(" · ")}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function SearchFallback({
  id,
  failed,
  lockedUserIds,
  members,
  onChange,
  strings,
  onSearchError,
}: {
  id: string;
  failed: boolean;
  lockedUserIds: string[];
  members: PersonSuggestion[];
  onChange: (next: PersonSuggestion[]) => void;
  strings: ChatNewChatStrings;
  onSearchError: (error: PeopleSearchError) => void;
}) {
  const add = (person: PersonSuggestion) =>
    onChange(
      members.some((entry) => entry.userId === person.userId)
        ? members
        : [...members, person],
    );

  return (
    <div className="flex flex-col gap-3">
      {failed ? (
        <p className="text-2sm text-ink-soft">{strings.rosterFailed}</p>
      ) : null}
      <PeopleSearch
        id={id}
        placeholder={strings.searchPlaceholder}
        strings={{ searching: strings.searching, noMatches: strings.noMatches }}
        excludeUserIds={[
          ...lockedUserIds,
          ...members.map((entry) => entry.userId),
        ]}
        onPick={add}
        onError={onSearchError}
      />
      {members.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {members.map((person) => (
            <li key={person.userId}>
              <span className="flex items-center gap-2 rounded-full bg-canvas-deep py-1 pr-1 pl-2 text-2sm">
                <ChatAvatar
                  svg={person.avatarSvg}
                  size="sm"
                />
                <span className="max-w-32 truncate">{person.name}</span>
                <button
                  type="button"
                  aria-label={person.name}
                  onClick={() =>
                    onChange(
                      members.filter((entry) => entry.userId !== person.userId),
                    )
                  }
                  className="grid size-5 place-items-center rounded-full text-ink-soft hover:bg-canvas-deeper hover:text-ink"
                >
                  <X className="size-3" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function RosterSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-10 w-full rounded-lg" />
      <div className="flex gap-2">
        <Skeleton className="h-8 w-20 rounded-full" />
        <Skeleton className="h-8 w-20 rounded-full" />
        <Skeleton className="h-8 w-20 rounded-full" />
      </div>
      <div className="flex flex-col gap-3 rounded-lg border border-line p-3">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
      </div>
    </div>
  );
}

const toSuggestion = ({
  userId,
  name,
  avatarSvg,
}: GroupCandidateView): PersonSuggestion => ({
  userId,
  name,
  avatarSvg,
  subtitle: null,
});
