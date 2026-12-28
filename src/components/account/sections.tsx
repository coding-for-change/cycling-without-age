"use client";

import {
  Ban,
  Bell,
  CalendarSync,
  CircleUserRound,
  KeyRound,
  Languages,
  LifeBuoy,
  Scale,
  SunMoon,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { AppearanceSection } from "./appearance-section";
import { BlockedSection } from "./blocked-section";
import { CalendarSection } from "./calendar-section";
import { DangerSection } from "./danger-section";
import { LanguageSection } from "./language-section";
import { LegalSection } from "./legal-section";
import { NotificationsSection } from "./notifications-section";
import { PasskeysSection } from "./passkeys-section";
import { ProfileSection } from "./profile-section";
import { SupportSection } from "./support-section";
import type { AccountData, AccountStrings } from "./types";

export type AccountSectionKey =
  | "profile"
  | "language"
  | "appearance"
  | "notifications"
  | "calendar"
  | "passkeys"
  | "blocked"
  | "support"
  | "legal"
  | "danger";

type AccountSection = {
  key: AccountSectionKey;
  icon: LucideIcon;
  visible?: (data: AccountData) => boolean;
};

const ACCOUNT_SECTIONS: AccountSection[] = [
  { key: "profile", icon: CircleUserRound },
  { key: "language", icon: Languages },
  { key: "appearance", icon: SunMoon },
  { key: "notifications", icon: Bell },
  {
    key: "calendar",
    icon: CalendarSync,
    visible: (data) => data.hasRides || data.calendarFeed !== null,
  },
  { key: "passkeys", icon: KeyRound },
  {
    key: "blocked",
    icon: Ban,
    visible: (data) => data.blockedPeople.length > 0,
  },
  { key: "support", icon: LifeBuoy },
  { key: "legal", icon: Scale },
  { key: "danger", icon: TriangleAlert },
];

export const accountSections = (data: AccountData) =>
  ACCOUNT_SECTIONS.filter((section) => section.visible?.(data) ?? true);

export const sectionTitle = (strings: AccountStrings, key: AccountSectionKey) =>
  strings[key].title;

export function AccountSectionBody({
  section,
  label,
  data,
}: {
  section: AccountSectionKey;
  label?: string;
  data: AccountData;
}) {
  switch (section) {
    case "profile":
      return (
        <ProfileSection
          data={data}
          label={label}
        />
      );
    case "language":
      return (
        <LanguageSection
          data={data}
          label={label}
        />
      );
    case "appearance":
      return (
        <AppearanceSection
          data={data}
          label={label}
        />
      );
    case "notifications":
      return (
        <NotificationsSection
          data={data}
          label={label}
        />
      );
    case "calendar":
      return (
        <CalendarSection
          data={data}
          label={label}
        />
      );
    case "passkeys":
      return (
        <PasskeysSection
          data={data}
          label={label}
        />
      );
    case "blocked":
      return (
        <BlockedSection
          data={data}
          label={label}
        />
      );
    case "support":
      return (
        <SupportSection
          data={data}
          label={label}
        />
      );
    case "legal":
      return (
        <LegalSection
          data={data}
          label={label}
        />
      );
    case "danger":
      return (
        <DangerSection
          data={data}
          label={label}
        />
      );
  }
}
