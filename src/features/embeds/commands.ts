import type { CommandContributor } from "@/lib/commands";

export const commands: CommandContributor = (dict) => [
  {
    id: "embeds",
    group: "navigate",
    label: dict.admin.nav.embeds,
    icon: "embeds",
    run: { kind: "navigate", href: "/admin/embeds" },
    keywords: ["embed", "widget", "iframe", "wordpress", "homepage", "public"],
  },
  {
    id: "new-embed",
    group: "create",
    label: dict.admin.commands.newEmbed,
    icon: "embeds",
    run: { kind: "navigate", href: "/admin/embeds?new=1" },
    keywords: ["embed", "widget", "iframe", "wordpress", "add"],
  },
];
