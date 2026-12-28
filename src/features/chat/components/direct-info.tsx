"use client";

import { Flag } from "lucide-react";
import { BlockPerson } from "@/features/blocks/components/block-person";
import type {
  BlockStrings,
  Person,
} from "@/features/blocks/components/use-unblock";
import { AppDrawer } from "@/components/app-drawer";
import { Button } from "@/components/ui/button";
import type { ConversationSummary } from "../schemas";
import { MuteSection, useInfoParam } from "./conversation-info";
import type { ChatStrings } from "./strings";

export function DirectInfo({
  conversation,
  name,
  reportLabel,
  onReport,
  person,
  blocked,
  strings,
  blockStrings,
  language,
}: {
  conversation: ConversationSummary;
  name: string;
  reportLabel: string;
  onReport: (() => void) | null;
  /** Null once the other account is deleted. */
  person: Person | null;
  blocked: boolean;
  strings: ChatStrings;
  blockStrings: BlockStrings;
  language: string;
}) {
  const { open, close } = useInfoParam();

  return (
    <AppDrawer
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      title={name}
    >
      <div className="flex flex-col gap-6">
        <MuteSection
          conversation={conversation}
          strings={strings}
          language={language}
        />
        <div className="flex flex-col items-start">
          {onReport ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                close();
                onReport();
              }}
              className="min-h-11 text-2sm font-normal text-ink-soft hover:text-ink"
            >
              <Flag aria-hidden />
              {reportLabel}
            </Button>
          ) : null}
          {person ? (
            <BlockPerson
              person={person}
              blocked={blocked}
              strings={blockStrings}
              language={language}
            />
          ) : null}
        </div>
      </div>
    </AppDrawer>
  );
}
