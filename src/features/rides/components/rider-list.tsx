"use client";

import type { ReactNode } from "react";
import { Phone, X } from "lucide-react";
import type { NotifyLabels } from "@/components/action-feedback";
import { ConfirmButton } from "@/components/confirm-button";
import { PersonAvatar } from "@/components/person-avatar";
import {
  RiderNote,
  WheelchairBikeBadge,
} from "@/components/riders/riding-needs";
import { formatMessage } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locales";
import { cn } from "@/lib/utils";
import { removeWalkUpAction } from "../actions";
import type { RosterAttendanceName } from "../schemas";
import { AnswerBadge, type SeatAnswer } from "./answer-badge";
import { AttendanceBadge } from "./attendance-badge";

export type RiderEntry = {
  id: string;
  name: string;
  walkUp: boolean;
  attendance: RosterAttendanceName;
  answer?: SeatAnswer | null;
  pickup?: string | null;
  phone?: string | null;
  bookedBy?: string | null;
  message?: ReactNode;
  wheelchair?: boolean;
  note?: string | null;
  avatar?: { svg: string; photoUrl: string | null };
};

export type RiderListLabels = {
  noShow: string;
  walkUpBadge: string;
  removeWalkUp: string;
  removed: string;
  removeTitle: string;
  removeBody: string;
  removeConfirm: string;
  cancel: string;
  call?: string;
  bookedBy?: string;
  wheelchair?: string;
  note?: string;
  errors: NotifyLabels["errors"];
};

export function RiderList({
  rideId,
  entries,
  walkUpsOpen,
  language,
  labels,
  empty,
  compact = false,
}: {
  rideId: string;
  entries: RiderEntry[];
  walkUpsOpen: boolean;
  language: Locale;
  labels: RiderListLabels;
  empty: string;
  compact?: boolean;
}) {
  const say = (template: string, values: Record<string, string | number>) =>
    formatMessage(template, values, language);

  if (!entries.length)
    return (
      <p
        className={cn(
          "border border-line p-4 text-2sm text-ink-soft",
          compact ? "rounded-lg" : "rounded-2xl",
        )}
      >
        {empty}
      </p>
    );

  return (
    <ul
      className={cn(
        "divide-y divide-line border border-line",
        compact ? "rounded-lg text-2sm" : "rounded-2xl",
      )}
    >
      {entries.map((entry) => (
        <li
          key={entry.id}
          className={cn(
            "flex flex-col justify-center gap-3",
            compact ? "min-h-10 px-3 py-1" : "min-h-14 px-4 py-3",
          )}
        >
          <div className="flex items-center gap-3">
            {entry.avatar && !compact ? (
              <PersonAvatar
                svg={entry.avatar.svg}
                photoUrl={entry.avatar.photoUrl}
                size="lg"
              />
            ) : null}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex min-w-0 items-center gap-1.25">
                <span className={cn("truncate", !compact && "font-medium")}>
                  {entry.name}
                </span>
                {entry.wheelchair && labels.wheelchair ? (
                  <WheelchairBikeBadge
                    label={labels.wheelchair}
                    iconOnly
                  />
                ) : null}
              </span>
              {entry.pickup ? (
                <span className="truncate text-2sm text-ink-soft">
                  {entry.pickup}
                </span>
              ) : null}
              {entry.walkUp && !compact ? (
                <span className="truncate text-2sm text-ink-soft">
                  {labels.walkUpBadge}
                </span>
              ) : null}
              {entry.bookedBy && labels.bookedBy ? (
                <span className="truncate text-2sm text-ink-soft">
                  {say(labels.bookedBy, { name: entry.bookedBy })}
                </span>
              ) : null}
            </span>
            <AnswerBadge answer={entry.answer} />
            {entry.attendance === "noShow" ? (
              <AttendanceBadge
                attendance="noShow"
                label={labels.noShow}
              />
            ) : null}
            {entry.phone && labels.call ? (
              <a
                href={`tel:${entry.phone.replace(/[^\d+]/g, "")}`}
                aria-label={say(labels.call, { name: entry.name })}
                title={entry.phone}
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.25 rounded-full border border-line text-2sm tabular-nums transition-colors hover:bg-canvas-deep motion-reduce:transition-none sm:px-3"
              >
                <Phone
                  aria-hidden
                  className="size-4"
                />
                <span className="max-sm:hidden">{entry.phone}</span>
              </a>
            ) : (
              (entry.message ?? null)
            )}
            {walkUpsOpen && entry.walkUp ? (
              <ConfirmButton
                iconOnly
                variant="ghost"
                destructive
                icon={<X aria-hidden />}
                label={say(labels.removeWalkUp, { name: entry.name })}
                title={say(labels.removeTitle, { name: entry.name })}
                body={labels.removeBody}
                confirm={labels.removeConfirm}
                cancel={labels.cancel}
                done={say(labels.removed, { name: entry.name })}
                errors={labels.errors}
                className={cn(
                  "shrink-0 rounded-full text-ink-soft hover:bg-canvas-deep hover:text-ink",
                  compact ? "size-7" : "size-11",
                )}
                action={() => removeWalkUpAction({ rideId, entryId: entry.id })}
              />
            ) : null}
          </div>
          {entry.note?.trim() && labels.note ? (
            <RiderNote
              label={labels.note}
              note={entry.note.trim()}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}
