import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { AssignmentAttendanceName } from "../schemas";

const TONE: Record<AssignmentAttendanceName, string> = {
  signedUp: "border-line text-ink-soft",
  completed: "border-transparent bg-mint text-ink",
  noShow: "border-transparent bg-canvas-deeper text-ink-soft",
};

/** Where a pilot stands on a ride. */
export function AttendanceBadge({
  attendance,
  label,
  className,
}: {
  attendance: AssignmentAttendanceName;
  label: string;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(TONE[attendance], className)}
    >
      {label}
    </Badge>
  );
}
