"use client";

import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { AppDrawer } from "@/components/app-drawer";

export function TrishawDetails({
  name,
  model,
  label,
  children,
}: {
  name: string;
  model: string | null;
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${label}: ${name}`}
        onClick={() => setOpen(true)}
        className="flex cursor-pointer self-end sm:col-start-2 sm:row-start-1 sm:self-baseline items-center gap-0.5 text-2sm text-ink-soft outline-none transition-colors group-hover:text-ink after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-ink focus-visible:after:ring-inset motion-reduce:transition-none"
      >
        {label}
        <ChevronRight
          aria-hidden
          className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </button>
      <AppDrawer
        open={open}
        onOpenChange={setOpen}
        title={name}
        description={model}
        bodyClassName="pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        {children}
      </AppDrawer>
    </>
  );
}
