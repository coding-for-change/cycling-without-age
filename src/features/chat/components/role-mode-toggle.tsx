"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ChapterRole } from "@/lib/access";
import { ROLE_ORDER, roleGroupLabels } from "./group-picks";
import type { ChatNewChatStrings } from "./strings";

const HAND_PICKED = "hand";

export function RoleModeToggle({
  value,
  onChange,
  label,
  strings,
  disabled = false,
  rolesLocked = false,
}: {
  value: ChapterRole | null;
  onChange: (role: ChapterRole | null) => void;
  label: string;
  strings: ChatNewChatStrings;
  disabled?: boolean;
  rolesLocked?: boolean;
}) {
  const labels = roleGroupLabels(strings);

  return (
    <ToggleGroup
      type="single"
      value={value ?? HAND_PICKED}
      disabled={disabled}
      onValueChange={(next) => {
        if (!next) return;
        const role = next === HAND_PICKED ? null : (next as ChapterRole);
        if (role !== value) onChange(role);
      }}
      aria-label={label}
      spacing={0.5}
      className="grid w-full auto-cols-fr grid-flow-col rounded-lg bg-canvas-deep p-0.5"
    >
      {[
        { value: HAND_PICKED, label: strings.handPicked },
        ...ROLE_ORDER.map((role) => ({ value: role, label: labels[role] })),
      ].map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          disabled={rolesLocked && option.value !== HAND_PICKED}
          className="h-9 min-w-0 rounded-md px-2 text-xs font-medium text-ink-soft transition-[background-color,color,box-shadow] hover:bg-transparent hover:text-ink focus-visible:ring-2 focus-visible:ring-ink data-[state=on]:bg-canvas data-[state=on]:text-ink data-[state=on]:shadow-xs"
        >
          <span className="truncate">{option.label}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
