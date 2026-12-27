"use client";

import { Bell, BellOff } from "lucide-react";
import type { ActionResult } from "@/components/action-feedback";
import type { InlineFieldLabels } from "@/components/inline-field";
import { SettingsGroup } from "@/components/settings-group";
import { ToggleRow } from "@/components/settings-rows";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { setNotificationPreferencesAction } from "@/features/profile/actions";
import type { Dictionary } from "@/lib/i18n";
import { isNative, requestNotificationPermission } from "@/lib/native/push";

export function ReportAlertsMenu({
  push,
  email,
  strings,
  labels,
}: {
  push: boolean;
  email: boolean;
  strings: Dictionary["admin"]["moderation"]["alerts"];
  labels: InlineFieldLabels;
}) {
  const Icon = push || email ? Bell : BellOff;

  const savePush = async (next: boolean): Promise<ActionResult> => {
    if (next && isNative() && !(await requestNotificationPermission()))
      return { ok: false, error: "permissionDenied" };
    return setNotificationPreferencesAction({ reportPush: next });
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline">
          <Icon aria-hidden />
          {strings.open}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80 max-w-[calc(100vw-2rem)] rounded-2xl border-line px-0 py-3"
      >
        <SettingsGroup
          label={strings.title}
          footer={strings.footer}
        >
          <ToggleRow
            value={push}
            label={strings.push.label}
            hint={strings.push.hint}
            labels={labels}
            onSave={savePush}
          />
          <ToggleRow
            value={email}
            label={strings.email.label}
            hint={strings.email.hint}
            labels={labels}
            onSave={(next) =>
              setNotificationPreferencesAction({ reportEmail: next })
            }
          />
        </SettingsGroup>
      </PopoverContent>
    </Popover>
  );
}
