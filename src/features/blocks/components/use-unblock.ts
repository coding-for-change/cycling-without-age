"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import type { Dictionary } from "@/lib/i18n";
import { formatMessage } from "@/lib/i18n/format";
import { haptics } from "@/lib/native/haptics";
import { unblockPersonAction } from "../actions";

export type BlockStrings = Dictionary["blocking"];

export type Person = { id: string; name: string };

export function useUnblock(strings: BlockStrings, language: string) {
  const [pending, startTransition] = useTransition();

  const unblock = ({ id, name }: Person) =>
    startTransition(async () => {
      const result = await unblockPersonAction({ userId: id });
      if (!result.ok) {
        haptics.error();
        toast.error(strings.failed);
        return;
      }
      haptics.success();
      toast.success(formatMessage(strings.unblocked, { name }, language));
    });

  return { pending, unblock };
}
