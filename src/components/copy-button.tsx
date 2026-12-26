"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { haptics } from "@/lib/native/haptics";
import { cn } from "@/lib/utils";

type CopyProps = {
  value: string;
  label: string;
  copiedLabel: string;
  className?: string;
};

function useCopy(value: string) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    navigator.clipboard.writeText(value).then(
      () => {
        haptics.tap();
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      },
      () => {},
    );
  };

  return { copied, copy };
}

export function CopyButton({
  value,
  label,
  copiedLabel,
  className,
}: CopyProps) {
  const { copied, copy } = useCopy(value);

  return (
    <Button
      type="button"
      variant="outline"
      className={cn("min-h-11", className)}
      onClick={copy}
    >
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      {copied ? copiedLabel : label}
    </Button>
  );
}

export function CopyIconButton({
  value,
  label,
  copiedLabel,
  className,
}: CopyProps) {
  const { copied, copy } = useCopy(value);

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label={copied ? copiedLabel : label}
      title={copied ? copiedLabel : label}
      className={cn(
        "size-9 border-line bg-paper text-ink-soft transition-[opacity,color] hover:bg-paper hover:text-ink",
        className,
        copied && "text-mint-ink opacity-100 hover:text-mint-ink",
      )}
      onClick={copy}
    >
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      <span
        role="status"
        className="sr-only"
      >
        {copied ? copiedLabel : null}
      </span>
    </Button>
  );
}
