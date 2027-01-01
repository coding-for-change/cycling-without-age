"use client";

import { useState } from "react";
import { fileUrl } from "@/lib/storage/file-url";
import { cn, getInitials } from "@/lib/utils";

export function ChapterLogo({
  fileId,
  name,
  className,
}: {
  fileId: string | null;
  name: string;
  className?: string;
}) {
  const [broken, setBroken] = useState<string | null>(null);

  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-(--r-card) bg-mint-tint font-display font-bold text-ink",
        className,
      )}
    >
      {fileId && fileId !== broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={fileUrl(fileId)}
          alt=""
          decoding="async"
          className="absolute inset-0 size-full object-cover"
          onError={() => setBroken(fileId)}
        />
      ) : (
        <span aria-hidden>{getInitials(name || "?")}</span>
      )}
    </span>
  );
}
