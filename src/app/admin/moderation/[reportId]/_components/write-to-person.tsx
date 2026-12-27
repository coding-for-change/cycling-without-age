"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { startDirectChatAction } from "@/features/chat/actions";
import { haptics } from "@/lib/native/haptics";

export function WriteToPerson({
  userId,
  label,
  failed,
}: {
  userId: string;
  label: string;
  failed: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const write = () =>
    startTransition(async () => {
      const result = await startDirectChatAction({ userId });
      if (result.ok) {
        router.push(`/admin/chat/${result.conversationId}`);
        return;
      }
      haptics.error();
      toast.error(failed);
    });

  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      onClick={write}
      className="w-full"
    >
      {label}
    </Button>
  );
}
