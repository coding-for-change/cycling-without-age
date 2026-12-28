"use client";

import { Button } from "@/components/ui/button";
import { formatMessage } from "@/lib/i18n/format";
import { useUnblock, type BlockStrings, type Person } from "./use-unblock";

/** Stands where the text field was in a private chat with someone blocked. */
export function BlockedNotice({
  person,
  strings,
  language,
}: {
  person: Person;
  strings: BlockStrings;
  language: string;
}) {
  const { pending, unblock } = useUnblock(strings, language);

  return (
    <div className="flex shrink-0 items-center justify-center gap-3 border-t border-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <p className="min-w-0 truncate text-2sm text-ink-soft">
        {formatMessage(strings.notice, { name: person.name }, language)}
      </p>
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() => unblock(person)}
        className="min-h-11 shrink-0"
      >
        {strings.undo}
      </Button>
    </div>
  );
}
