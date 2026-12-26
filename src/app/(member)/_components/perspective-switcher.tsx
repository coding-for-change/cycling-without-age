"use client";

import Image from "next/image";
import Link from "next/link";
import { Check, ChevronsUpDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { ICONS } from "@/components/icons";
import type { Perspective } from "@/lib/access";
import type { PerspectiveChoice } from "@/lib/perspectives";

export function PerspectiveSwitcher({
  perspectives,
  activePerspective,
  strings,
}: {
  perspectives: PerspectiveChoice[];
  activePerspective: Perspective;
  strings: { switchLabel: string; label: string };
}) {
  const identity = (
    <>
      <Image
        src="/logo.png"
        alt="Cycling Without Age"
        width={112}
        height={40}
        priority
        className="brand-logo h-10 w-auto group-data-[collapsible=icon]:hidden"
      />
      <Image
        src="/cwa-mark.png"
        alt="Cycling Without Age"
        width={32}
        height={32}
        className="brand-logo hidden size-8 object-contain group-data-[collapsible=icon]:block"
      />
    </>
  );

  if (perspectives.length < 2)
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <div className="flex h-12 items-center p-2 group-data-[collapsible=icon]:p-0!">
            {identity}
          </div>
        </SidebarMenuItem>
      </SidebarMenu>
    );

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              aria-label={strings.switchLabel}
              className="data-[state=open]:bg-canvas-deeper"
            >
              {identity}
              <ChevronsUpDown
                aria-hidden
                className="ml-auto size-4 text-ink-soft"
              />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            side="bottom"
            sideOffset={8}
            className="min-w-64 rounded-2xl border-line p-2"
          >
            <DropdownMenuLabel className="text-xs text-ink-soft">
              {strings.label}
            </DropdownMenuLabel>
            {perspectives.map((option) => {
              const Icon = ICONS[option.icon];
              const current = option.perspective === activePerspective;

              return (
                <DropdownMenuItem
                  key={option.perspective}
                  asChild
                  className="gap-3 rounded-xl py-2.5"
                >
                  <Link
                    href={option.href}
                    aria-current={current ? "true" : undefined}
                  >
                    <Icon
                      aria-hidden
                      className="size-4 text-ink-soft"
                    />
                    {option.label}
                    {current && (
                      <Check
                        aria-hidden
                        className="ml-auto size-4"
                      />
                    )}
                  </Link>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
