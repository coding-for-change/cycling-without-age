import Link from "next/link";
import { Plus } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { chat } from "@/features/chat";
import { moderation, reviewReachOf } from "@/features/moderation";
import { scopeChapters } from "@/lib/access";
import { requireAdminScope } from "@/lib/auth-guards";
import { getDictionary, getLocale } from "@/lib/i18n";
import { loadAccount } from "@/components/account/load-account";
import { CollapseSidebarOn } from "@/components/collapse-sidebar-on";
import { UserMenu } from "@/components/user-menu";
import { resolveNav } from "../nav";
import { perspectiveChoices, roleLabel } from "@/lib/perspectives";
import { scopeChoices } from "../scopes";
import { scopeArgOf, storedActiveScope } from "../scope-cookie";
import { AdminNav } from "./admin-nav";
import { CommandHint } from "./command-hint";
import { ScopeSwitcher } from "./scope-switcher";

export async function AdminSidebar() {
  const [{ session, scope }, dict, account, locale] = await Promise.all([
    requireAdminScope(),
    getDictionary(),
    loadAccount(),
    getLocale(),
  ]);

  const stored = await storedActiveScope(scope);
  const [unread, openReports] = await Promise.all([
    chat.countUnreadConversations(session.user.id),
    moderation.countOpenReports(
      reviewReachOf(session.user.id, scope),
      stored.kind === "all"
        ? null
        : scopeChapters(scope, stored).map((chapter) => chapter.id),
    ),
  ]);
  const items = resolveNav(scope, dict.admin.nav, stored);
  const inGroup = (group: string) => items.filter((i) => i.group === group);

  return (
    <Sidebar
      variant="inset"
      collapsible="icon"
    >
      <CollapseSidebarOn prefix="/admin/chat" />
      <SidebarHeader className="pt-safe">
        <ScopeSwitcher
          perspectives={perspectiveChoices(session.access, dict)}
          activePerspective="admin"
          scopes={scopeChoices(scope, dict, locale)}
          defaultScope={scopeArgOf(stored)}
          roleLabel={roleLabel(session.access, dict)}
          strings={dict.admin.scope}
        />
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  tooltip={dict.admin.newRide}
                  className="bg-red font-medium text-white hover:bg-red-hover hover:text-white focus-visible:ring-ink active:bg-red-hover active:text-white"
                >
                  <Link href="/admin/rides?new=1">
                    <Plus aria-hidden />
                    <span>{dict.admin.newRide}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <AdminNav
          items={inGroup("main")}
          groupLabel={dict.admin.navLabel}
          badges={{ chat: unread }}
        />
        <AdminNav
          items={inGroup("organisation")}
          label={dict.admin.navGroups.organisation}
          groupLabel={dict.admin.navGroups.organisation}
          badges={{ moderation: openReports }}
        />
      </SidebarContent>

      <SidebarFooter className="pb-safe">
        <AdminNav
          items={inGroup("footer")}
          groupLabel={dict.admin.navGroups.footer}
        />
        <CommandHint label={dict.admin.commands.hint} />
        {account ? (
          <UserMenu
            data={account}
            activePerspective="admin"
            strings={{
              ...dict.admin.user,
              signOut: dict.common.signOut,
            }}
          />
        ) : null}
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
