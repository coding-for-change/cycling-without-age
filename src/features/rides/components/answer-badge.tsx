import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { AnswerStanding } from "../booking-answer";

export type SeatAnswer = { value: AnswerStanding; label: string };

/** What the rider's side said to a seat an admin booked for them. */
export function AnswerBadge({
  answer,
  className,
}: {
  answer: SeatAnswer | null | undefined;
  className?: string;
}) {
  if (!answer) return null;
  return (
    <Badge
      variant="outline"
      className={cn(
        "shrink-0",
        answer.value === "accepted"
          ? "border-transparent bg-mint-tint text-ink"
          : "border-line text-ink-soft",
        className,
      )}
    >
      {answer.label}
    </Badge>
  );
}
