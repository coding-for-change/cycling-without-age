"use client";

import { useTransition, type MouseEvent } from "react";
import { ExternalLink, FileText } from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@/components/ui/spinner";
import { haptics } from "@/lib/native/haptics";
import { isNative } from "@/lib/native/platform";
import { fileUrl } from "@/lib/storage/file-url";
import { manualLinkAction } from "../../actions";

export function ManualLink({
  fileId,
  name,
  open,
  failed,
}: {
  fileId: string;
  name: string;
  open: string;
  failed: string;
}) {
  const [pending, startTransition] = useTransition();

  const openInSystemViewer = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isNative()) return;
    event.preventDefault();
    if (pending) return;
    startTransition(async () => {
      const result = await manualLinkAction(fileId).catch(() => null);
      if (result?.ok) {
        window.location.assign(result.url);
        return;
      }
      haptics.error();
      toast.error(failed);
    });
  };

  return (
    <a
      href={fileUrl(fileId)}
      target="_blank"
      rel="noopener noreferrer"
      aria-busy={pending}
      onClick={openInSystemViewer}
      className="flex min-h-16 items-center gap-3 rounded-2xl border border-line p-3 transition-colors outline-none hover:bg-canvas-deep focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none"
    >
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-xl bg-mint-tint text-ink"
      >
        {pending ? (
          <Spinner className="size-5" />
        ) : (
          <FileText className="size-5" />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{name}</span>
        <span className="text-2sm text-ink-soft">{open}</span>
      </span>
      <ExternalLink
        aria-hidden
        className="size-4 shrink-0 text-ink-soft"
      />
    </a>
  );
}
