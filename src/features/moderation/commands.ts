import type { CommandContributor } from "@/lib/commands";

export const commands: CommandContributor = (dict) => [
  {
    id: "moderation",
    group: "navigate",
    label: dict.admin.nav.moderation,
    icon: "moderation",
    run: { kind: "navigate", href: "/admin/moderation" },
    keywords: ["reported", "flagged", "abuse", "harassment", "spam", "safety"],
  },
];
