import { Accessibility } from "lucide-react";
import { cn } from "@/lib/utils";

export type RidingNeedsValue = {
  needsWheelchairBike: boolean;
  note: string | null;
};

export type RidingNeedsLabels = { wheelchair: string; note: string };

export const hasRidingNeeds = (needs: RidingNeedsValue) =>
  needs.needsWheelchairBike || Boolean(needs.note?.trim());

export function WheelchairBikeBadge({
  label,
  iconOnly = false,
  className,
}: {
  label: string;
  iconOnly?: boolean;
  className?: string;
}) {
  return (
    <span
      title={iconOnly ? label : undefined}
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.25 rounded-full bg-mint text-xs font-medium text-ink",
        iconOnly ? "size-5 justify-center" : "px-2 py-0.5",
        className,
      )}
    >
      <Accessibility
        aria-hidden
        className="size-3.5"
      />
      <span className={cn(iconOnly && "sr-only")}>{label}</span>
    </span>
  );
}

export function RiderNote({
  label,
  note,
  className,
}: {
  label: string;
  note: string;
  className?: string;
}) {
  return (
    <div className={cn("grid min-w-0 gap-1", className)}>
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="rounded-xl bg-mint-tint px-3 py-2 text-2sm break-words whitespace-pre-wrap text-ink">
        {note}
      </p>
    </div>
  );
}

export function RidingNeeds({
  needs,
  labels,
  className,
}: {
  needs: RidingNeedsValue;
  labels: RidingNeedsLabels;
  className?: string;
}) {
  const note = needs.note?.trim();
  if (!needs.needsWheelchairBike && !note) return null;
  return (
    <div className={cn("grid min-w-0 gap-2", className)}>
      {needs.needsWheelchairBike ? (
        <WheelchairBikeBadge label={labels.wheelchair} />
      ) : null}
      {note ? (
        <RiderNote
          label={labels.note}
          note={note}
        />
      ) : null}
    </div>
  );
}
