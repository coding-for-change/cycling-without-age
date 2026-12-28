import type { ChapterRole } from "@/lib/access";
import type { GroupCandidateView, PersonSuggestion } from "../actions";

export const ROLE_ORDER: ChapterRole[] = ["pilot", "admin", "passenger"];

export type RolePreset = {
  key: "everyone" | ChapterRole;
  group: GroupCandidateView[];
};

export const toSuggestion = ({
  userId,
  name,
  avatarSvg,
}: GroupCandidateView): PersonSuggestion => ({
  userId,
  name,
  avatarSvg,
  subtitle: null,
});

export const holdersOf = (people: GroupCandidateView[], role: ChapterRole) =>
  people.filter((person) => person.roles.includes(role));

export const rolePresets = (people: GroupCandidateView[]): RolePreset[] =>
  [
    { key: "everyone" as const, group: people },
    ...ROLE_ORDER.map((role) => ({
      key: role,
      group: holdersOf(people, role),
    })),
  ].filter((preset) => preset.group.length > 0);

export const allPicked = (
  members: PersonSuggestion[],
  group: GroupCandidateView[],
) => {
  const chosen = new Set(members.map((entry) => entry.userId));
  return group.every((person) => chosen.has(person.userId));
};

export const pickGroup = (
  members: PersonSuggestion[],
  group: GroupCandidateView[],
  on: boolean,
): PersonSuggestion[] => {
  const chosen = new Set(members.map((entry) => entry.userId));
  if (on)
    return [
      ...members,
      ...group.filter((person) => !chosen.has(person.userId)).map(toSuggestion),
    ];
  const leaving = new Set(group.map((person) => person.userId));
  return members.filter((entry) => !leaving.has(entry.userId));
};

export const pickOne = (
  members: PersonSuggestion[],
  person: GroupCandidateView,
  on: boolean,
) => pickGroup(members, [person], on);

export const matchingName = (people: GroupCandidateView[], filter: string) => {
  const needle = filter.trim().toLocaleLowerCase();
  return needle
    ? people.filter((person) =>
        person.name.toLocaleLowerCase().includes(needle),
      )
    : people;
};

type RoleStrings = {
  followsPilot: string;
  followsAdmin: string;
  followsPassenger: string;
  rolePilot: string;
  roleAdmin: string;
  rolePassenger: string;
  followsPilotHint: string;
  followsAdminHint: string;
  followsPassengerHint: string;
};

export const roleGroupLabels = (
  strings: RoleStrings,
): Record<ChapterRole, string> => ({
  pilot: strings.rolePilot,
  admin: strings.roleAdmin,
  passenger: strings.rolePassenger,
});

export const followsHints = (
  strings: RoleStrings,
): Record<ChapterRole, string> => ({
  pilot: strings.followsPilotHint,
  admin: strings.followsAdminHint,
  passenger: strings.followsPassengerHint,
});

export const followsLabels = (
  strings: RoleStrings,
): Record<ChapterRole, string> => ({
  pilot: strings.followsPilot,
  admin: strings.followsAdmin,
  passenger: strings.followsPassenger,
});
