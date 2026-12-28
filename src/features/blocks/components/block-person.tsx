"use client";

import { useState } from "react";
import { Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMessage } from "@/lib/i18n/format";
import { BlockDialog } from "./block-dialog";
import { useUnblock, type BlockStrings, type Person } from "./use-unblock";

/** One quiet row that blocks a person, or takes it back. */
export function BlockPerson({
  person,
  blocked,
  strings,
  language,
}: {
  person: Person;
  blocked: boolean;
  strings: BlockStrings;
  language: string;
}) {
  const [asking, setAsking] = useState(false);
  const { pending, unblock } = useUnblock(strings, language);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        disabled={pending}
        onClick={() => (blocked ? unblock(person) : setAsking(true))}
        className="min-h-11 text-2sm font-normal text-ink-soft hover:text-ink"
      >
        <Ban aria-hidden />
        {formatMessage(
          blocked ? strings.unblock : strings.block,
          { name: person.name },
          language,
        )}
      </Button>
      <BlockDialog
        person={person}
        open={asking}
        onClose={() => setAsking(false)}
        strings={strings}
        language={language}
      />
    </>
  );
}
