"use client";

import { Flag } from "lucide-react";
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
  strings,
  language,
}: {
  conversation: ConversationSummary;
  name: string;
  reportLabel: string;
  onReport: (() => void) | null;
  strings: ChatStrings;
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
        {onReport ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              close();
              onReport();
            }}
            className="min-h-11 self-start text-2sm font-normal text-ink-soft hover:text-ink"
          >
            <Flag aria-hidden />
            {reportLabel}
          </Button>
        ) : null}
      </div>
    </AppDrawer>
  );
}
