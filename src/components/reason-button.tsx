"use client";

import { useRef, useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function ReasonButton({
  reason,
  disabled,
  onClick,
  title,
  className,
  ...props
}: ComponentProps<typeof Button> & { reason?: string | null }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const pressed = useRef(false);
  const blocked = Boolean(reason) && !disabled;

  return (
    <TooltipProvider>
      <Tooltip
        open={blocked && open}
        onOpenChange={(next) => {
          if (next || !pressed.current) setOpen(next);
        }}
      >
        <TooltipTrigger
          asChild
          ref={trigger}
          onClick={(event) => {
            if (!blocked) return;
            event.preventDefault();
            setOpen(true);
          }}
          onPointerDown={() => {
            pressed.current = true;
          }}
          onPointerUp={() => {
            pressed.current = false;
          }}
          onPointerCancel={() => {
            pressed.current = false;
          }}
          onPointerLeave={() => {
            pressed.current = false;
          }}
        >
          <Button
            {...props}
            disabled={disabled}
            aria-disabled={blocked || undefined}
            title={blocked ? undefined : title}
            onClick={blocked ? undefined : onClick}
            className={cn(
              className,
              blocked && "cursor-not-allowed opacity-50",
            )}
          />
        </TooltipTrigger>
        <TooltipContent
          sideOffset={4}
          collisionPadding={12}
          className="max-w-80 text-pretty"
          onPointerDownOutside={(event) => {
            if (trigger.current?.contains(event.target as Node))
              event.preventDefault();
          }}
        >
          {reason}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
