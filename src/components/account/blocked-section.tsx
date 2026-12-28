"use client";

import { SettingsGroup, SettingsItem } from "@/components/settings-group";
import { Button } from "@/components/ui/button";
import { useUnblock } from "@/features/blocks/components/use-unblock";
import { formatMessage } from "@/lib/i18n/format";
import type { AccountData } from "./types";

export function BlockedSection({
  data,
  label,
}: {
  data: AccountData;
  label?: string;
}) {
  const { blockedPeople, blocking, language } = data;
  const { pending, unblock } = useUnblock(blocking, language);

  return (
    <SettingsGroup
      label={label}
      footer={data.strings.blocked.body}
    >
      {blockedPeople.map((person) => (
        <SettingsItem key={person.id}>
          <span className="min-w-0 flex-1 truncate text-sm font-medium">
            {person.name}
          </span>
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => unblock(person)}
            aria-label={formatMessage(
              blocking.unblock,
              { name: person.name },
              language,
            )}
            className="-mr-3 min-h-11 text-ink-soft hover:text-ink"
          >
            {blocking.undo}
          </Button>
        </SettingsItem>
      ))}
    </SettingsGroup>
  );
}
