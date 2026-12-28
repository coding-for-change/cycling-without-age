import { commands as adminsCommands } from "@/features/admins/commands";
import { commands as chapterCommands } from "@/features/chapters/commands";
import { commands as chatCommands } from "@/features/chat/commands";
import { commands as embedCommands } from "@/features/embeds/commands";
import { commands as fleetCommands } from "@/features/fleet/commands";
import { commands as membershipCommands } from "@/features/membership/commands";
import { commands as moderationCommands } from "@/features/moderation/commands";
import { commands as passengerCommands } from "@/features/passengers/commands";
import { commands as rideRequestCommands } from "@/features/ride-requests/commands";
import { commands as rideCommands } from "@/features/rides/commands";
import { commands as trainingCommands } from "@/features/training/commands";
import type { ActiveScope, AdminScope, Perspective } from "@/lib/access";
import { collectCommands } from "@/lib/commands";
import type {
  CommandContributor,
  CommandEntry,
  IconKey,
  ResolvedCommand,
} from "@/lib/commands";
import type { Dictionary, Locale } from "@/lib/i18n";
import { LOCALE_LABELS, locales } from "@/lib/i18n/locales";
import { PERSPECTIVE_HOME } from "@/lib/redirects";
import { formatMessage } from "@/lib/i18n/format";
import { themes } from "@/lib/theme";
import { NAV, navHref, type NavItem, type NavKey } from "./nav";
import { scopeChoices } from "./scopes";

export type AdminCommandContext = {
  perspectives: readonly Perspective[];
  locale: Locale;
  active?: ActiveScope;
};

const CONTRIBUTORS: readonly CommandContributor[] = [
  membershipCommands,
  passengerCommands,
  chapterCommands,
  adminsCommands,
  chatCommands,
  rideCommands,
  trainingCommands,
  rideRequestCommands,
  fleetCommands,
  moderationCommands,
  embedCommands,
];

/** Search-assist only, never displayed — English regardless of the dictionary. */
const SHELL_KEYWORDS: Partial<Record<NavKey, readonly string[]>> = {
  overview: ["dashboard", "home", "today"],
  bikes: ["bikes", "rickshaw", "trishaw", "service"],
  chat: ["chat", "conversations", "inbox"],
  reports: ["statistics", "numbers", "hours", "export"],
  help: ["support", "guides", "docs", "contact"],
};

const PERSPECTIVE_ICON: Record<Perspective, IconKey> = {
  admin: "admin",
  pilot: "pilot",
  passenger: "passenger",
};

const shellEntry = (dict: Dictionary, item: NavItem): CommandEntry => ({
  id: item.key,
  group: "navigate",
  label: dict.admin.nav[item.key],
  icon: item.icon,
  run: { kind: "navigate", href: item.href },
  keywords: SHELL_KEYWORDS[item.key],
  visible: item.visible,
});

/**
 * Walking `NAV` — rather than concatenating whatever the slices happen to
 * export — is what makes "every destination is in the palette, exactly once,
 * in sidebar order" structural instead of a convention. A slice claims its row
 * by href; the shell fills the rest. Anything a slice contributes that matches
 * no row still comes through (as `rest`), so a typo surfaces in the parity test
 * instead of vanishing.
 */
function staticEntries(dict: Dictionary): CommandEntry[] {
  const contributed = CONTRIBUTORS.flatMap((contribute) => contribute(dict));
  const byHref = new Map(
    contributed.flatMap((entry) =>
      entry.run.kind === "navigate" ? [[entry.run.href, entry] as const] : [],
    ),
  );

  const navigate = NAV.map(
    (item) => byHref.get(item.href) ?? shellEntry(dict, item),
  );
  const rest = contributed.filter((entry) => !navigate.includes(entry));

  return [...navigate, ...rest];
}

function withResolvedHrefs(
  commands: ResolvedCommand[],
  scope: AdminScope,
  active?: ActiveScope,
): ResolvedCommand[] {
  return commands.flatMap((command) => {
    const { run } = command;
    if (command.group !== "navigate" || run.kind !== "navigate")
      return [command];
    const item = NAV.find((row) => row.resolve && row.href === run.href);
    if (!item) return [command];
    const href = navHref(item, scope, active);
    return href ? [{ ...command, run: { kind: "navigate", href } }] : [];
  });
}

const perspectiveCommands = (
  dict: Dictionary,
  perspectives: readonly Perspective[],
): ResolvedCommand[] =>
  // One hat is not a choice — a switcher offering it is noise.
  perspectives.length < 2
    ? []
    : perspectives.map((perspective) => ({
        id: `perspective:${perspective}`,
        group: "perspective",
        label: {
          admin: dict.admin.commands.viewAsAdmin,
          pilot: dict.admin.commands.viewAsPilot,
          passenger: dict.admin.commands.viewAsPassenger,
        }[perspective],
        icon: PERSPECTIVE_ICON[perspective],
        run: { kind: "navigate", href: PERSPECTIVE_HOME[perspective] },
        keywords: [],
      }));

function scopeCommands(
  dict: Dictionary,
  scope: AdminScope,
  locale: Locale,
): ResolvedCommand[] {
  // Same list the sidebar switcher renders, from the same builder — the two had
  // already drifted on when "All chapters" is on offer. A single choice is not a
  // choice: every pick would be the view they are already looking at.
  const choices = scopeChoices(scope, dict, locale);
  if (choices.length < 2) return [];

  return choices.map(({ arg, label, icon }) => ({
    id: `scope:${arg}`,
    group: "scope",
    label,
    icon,
    run: { kind: "action", id: "scope.set", arg },
    keywords: [],
  }));
}

const accountCommands = (
  dict: Dictionary,
  active: Locale,
): ResolvedCommand[] => [
  ...locales
    .filter((locale) => locale !== active)
    .map((locale) => ({
      id: `locale:${locale}`,
      group: "account" as const,
      label: formatMessage(
        dict.admin.commands.language,
        { name: LOCALE_LABELS[locale].name },
        active,
      ),
      icon: "language" as const,
      run: { kind: "action" as const, id: "locale.set" as const, arg: locale },
      keywords: [],
    })),
  ...themes.map((theme) => ({
    id: `theme:${theme}`,
    group: "account" as const,
    label: formatMessage(
      dict.admin.commands.theme,
      { name: dict.common.theme[theme] },
      active,
    ),
    icon: "theme" as const,
    run: { kind: "action" as const, id: "theme.set" as const, arg: theme },
    keywords: ["dark mode", "light mode", "appearance"],
  })),
  {
    id: "sidebar-toggle",
    group: "account",
    label: dict.admin.commands.toggleSidebar,
    icon: "sidebar",
    run: { kind: "action", id: "sidebar.toggle" },
    shortcut: "⌘B",
    keywords: [],
  },
  {
    id: "sign-out",
    group: "account",
    label: dict.admin.commands.signOut,
    icon: "signOut",
    run: { kind: "action", id: "session.signOut" },
    keywords: [],
  },
];

export function adminCommands(
  dict: Dictionary,
  scope: AdminScope,
  ctx: AdminCommandContext,
): ResolvedCommand[] {
  return [
    ...withResolvedHrefs(
      collectCommands(staticEntries(dict), scope),
      scope,
      ctx.active,
    ),
    ...perspectiveCommands(dict, ctx.perspectives),
    ...scopeCommands(dict, scope, ctx.locale),
    ...accountCommands(dict, ctx.locale),
  ];
}
