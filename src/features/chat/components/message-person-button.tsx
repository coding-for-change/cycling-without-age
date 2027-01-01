"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { haptics } from "@/lib/native/haptics";
import { startDirectChatAction } from "../actions";

export function MessagePersonButton({
  userId,
  home,
  label,
  errors,
}: {
  userId: string;
  home: string;
  label: string;
  errors: { generic: string; rateLimited: string };
}) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await startDirectChatAction({ userId });
          if (!result.ok) {
            haptics.error();
            toast.error(
              result.error === "rateLimited"
                ? errors.rateLimited
                : errors.generic,
            );
            return;
          }
          router.push(`${home}/chat/${result.conversationId}`, {
            transitionTypes: ["push"],
          });
        })
      }
      className="grid size-11 shrink-0 place-items-center rounded-full border border-line transition-colors hover:bg-canvas-deep focus-visible:ring-2 focus-visible:ring-ink focus-visible:outline-none disabled:opacity-60 motion-reduce:transition-none"
    >
      <MessageCircle
        aria-hidden
        className="size-4"
      />
    </button>
  );
}
