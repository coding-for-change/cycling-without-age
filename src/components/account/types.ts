import type { ReactNode } from "react";
import type { BlockedPerson } from "@/features/blocks";
import type { CalendarFeedState } from "@/features/calendar-feeds/actions";
import type { Locale as Notation } from "@/lib/format";
import type { Dictionary } from "@/lib/i18n";
import type { Locale as UiLocale } from "@/lib/i18n/locales";
import type { Perspective } from "@/lib/access";
import type { PerspectiveChoice } from "@/lib/perspectives";
import { PERSPECTIVE_HOME } from "@/lib/redirects";
import type { OpenLegalDocument } from "./account-state";
import type { AccountSectionKey } from "./sections";

export type AccountStrings = Dictionary["account"];

export type AccountData = {
  strings: AccountStrings;
  notation: Notation;
  language: UiLocale;
  theme: Dictionary["common"]["theme"];
  profile: {
    name: string;
    email: string;
    avatar: string;
    avatarAnimated: string;
    photoUrl: string | null;
    href: string | null;
    linkLabel: string;
    people: { href: string; label: string } | null;
    birthDate: string | null;
    gender: "female" | "male" | "other" | null;
  };
  perspectives: PerspectiveChoice[];
  canDeleteAccount: boolean;
  ridersRemovedWithAccount: { id: string; name: string }[];
  notifications: {
    push: boolean;
    email: boolean;
    chatPush: boolean;
    chatEmail: boolean;
  };
  blockedPeople: BlockedPerson[];
  blocking: Dictionary["blocking"];
  hasRides: boolean;
  calendarFeed: CalendarFeedState | null;
  guidesHref: string;
  legal: Dictionary["legal"];
  signOutLabel: string;
  cancelLabel: string;
  riderNeeds: Dictionary["passenger"]["riderNeeds"] | null;
};

export type AccountChromeProps = {
  data: AccountData;
  activePerspective?: Perspective;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger?: ReactNode;
  section: AccountSectionKey;
  onSectionChange: (section: AccountSectionKey) => void;
  legalDocument: OpenLegalDocument | null;
  onCloseLegalDocument: () => void;
};

export const profileHref = (
  fallback: string | null,
  perspective: Perspective | undefined,
) =>
  fallback && perspective && perspective !== "admin"
    ? `${PERSPECTIVE_HOME[perspective]}/profile`
    : fallback;
