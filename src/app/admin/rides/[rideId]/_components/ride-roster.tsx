"use client";

import { useState, useTransition } from "react";
import { GripVertical, Plus, UserPlus } from "lucide-react";
import { notify, reportSave } from "@/components/action-feedback";
import { PersonPicker, type PersonOption } from "@/components/people-picker";
import { PersonChip } from "@/components/person-avatar";
import { useSaveStatus } from "@/components/save-status";
import { ReasonButton } from "@/components/reason-button";
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
  SortableOverlay,
} from "@/components/ui/sortable";
import {
  bookRiderAction,
  removeRiderAction,
  reorderRosterAction,
} from "@/features/rides/actions";
import { formatMessage } from "@/lib/i18n/format";
import {
  AnswerBadge,
  type SeatAnswer,
} from "@/features/rides/components/answer-badge";
import { AttendanceBadge } from "@/features/rides/components/attendance-badge";
import {
  RiderNote,
  WheelchairBikeBadge,
} from "@/components/riders/riding-needs";
import type { RosterAttendanceName } from "@/features/rides/schemas";
import type { Locale } from "@/lib/i18n/locales";
import { cn } from "@/lib/utils";
import {
  DetailEmpty,
  DetailList,
  DetailListRow,
  DetailSection,
} from "../../../_components/detail-page";
import {
  CountMeta,
  PanelAddButton,
  RowRemoveButton,
} from "../../../_components/side-panel";
import type { RosterLabels } from "./panel-labels";

type Person = {
  id: string;
  name: string;
  avatar: string;
  href: string | null;
  pickup: string | null;
  wheelchair?: boolean;
  note?: string | null;
  attendance?: { value: RosterAttendanceName; label: string };
  answer?: SeatAnswer | null;
};

type PickStrings = { search: string; empty: string };

const sameOrder = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

export function RideRoster({
  rideId,
  editable,
  riders,
  givenUp = [],
  walkUps = [],
  seated,
  choices,
  limit,
  language,
  labels,
  pick,
}: {
  rideId: string;
  editable: boolean;
  riders: Person[];
  givenUp?: Person[];
  walkUps?: Person[];
  seated?: number;
  choices: PersonOption[];
  limit: number | null;
  language: Locale;
  labels: RosterLabels & { givenUp: string; walkUps: string };
  pick: PickStrings;
}) {
  const report = useSaveStatus();
  const [pending, startTransition] = useTransition();
  const [dragging, setDragging] = useState(false);
  const serverOrder = riders.map((rider) => rider.id);
  const [order, setOrder] = useState(serverOrder);
  const [synced, setSynced] = useState(serverOrder);
  if (!sameOrder(synced, serverOrder)) {
    setSynced(serverOrder);
    setOrder(serverOrder);
  }

  const byId = new Map(riders.map((rider) => [rider.id, rider]));
  const shown = order.flatMap((id) => byId.get(id) ?? []);
  const count = riders.length;
  const listed = count + walkUps.length;
  const taken = seated ?? listed;
  const full = limit !== null && taken >= limit;
  const blocked = full
    ? labels.full
    : choices.length === 0
      ? labels.addRiderEmpty
      : null;
  const canAdd = editable && blocked === null;
  const say = (template: string, name: string) =>
    formatMessage(template, { name }, language);

  const book = (rider: PersonOption, position?: number) =>
    startTransition(async () => {
      const result = await bookRiderAction({
        rideId,
        passengerId: rider.id,
        position,
      });
      notify(result, {
        done:
          result.ok && !result.changed
            ? labels.unchanged
            : say(labels.riderAdded, rider.name),
        errors: labels.errors,
      });
    });

  const remove = (rider: Person) =>
    startTransition(async () => {
      const result = await removeRiderAction({
        rideId,
        passengerId: rider.id,
      });
      notify(result, {
        done:
          result.ok && !result.changed
            ? labels.unchanged
            : say(labels.removed, rider.name),
        errors: labels.errors,
      });
    });

  const reorder = (next: string[], previous: string[], undoing = false) => {
    setOrder(next);
    report("saving");
    startTransition(async () => {
      const result = await reorderRosterAction({ rideId, passengerIds: next });
      const ok = reportSave(result, {
        report,
        labels,
        undo: undoing ? undefined : () => reorder(previous, next, true),
        undoing,
      });
      if (!ok) setOrder(previous);
    });
  };

  return (
    <DetailSection
      title={labels.riders}
      description={
        listed > 0
          ? formatMessage(labels.ridersCount, { count: listed }, language)
          : undefined
      }
      meta={
        limit !== null ? (
          <CountMeta
            count={taken}
            max={limit}
            highlight={full}
            srLabel={formatMessage(
              labels.placesTaken,
              { count: taken, max: limit },
              language,
            )}
          />
        ) : null
      }
      action={
        editable && listed > 0 ? (
          <PersonPicker
            options={choices}
            onPick={(rider) => book(rider)}
            strings={pick}
          >
            <PanelAddButton
              disabled={pending}
              reason={blocked}
              label={labels.addRider}
            />
          </PersonPicker>
        ) : null
      }
      busy={pending}
      className="gap-3"
    >
      {listed === 0 ? (
        <DetailEmpty
          action={
            editable ? (
              <PersonPicker
                options={choices}
                onPick={(rider) => book(rider)}
                strings={pick}
                align="center"
              >
                <ReasonButton
                  type="button"
                  variant="outline"
                  disabled={pending}
                  reason={blocked}
                  className="h-8 border-line text-2sm"
                >
                  <UserPlus aria-hidden />
                  {labels.addRiderFirst}
                </ReasonButton>
              </PersonPicker>
            ) : null
          }
        >
          {labels.emptyRiders}
        </DetailEmpty>
      ) : count === 0 ? null : editable ? (
        <Sortable
          value={order}
          onValueChange={(next) => {
            if (!sameOrder(next, order)) reorder(next, order);
          }}
          onDragStart={() => setDragging(true)}
          onDragEnd={() => setDragging(false)}
          onDragCancel={() => setDragging(false)}
        >
          <SortableContent
            render={<ol />}
            className="grid rounded-lg border border-line"
          >
            {shown.map((rider, index) => (
              <SortableItem
                key={rider.id}
                value={rider.id}
                render={<li />}
                className={cn(
                  "group/row relative flex min-h-10 items-center gap-3 bg-canvas px-3 first:rounded-t-lg last:rounded-b-lg",
                  index > 0 && "border-t border-line",
                )}
              >
                <RiderRow
                  rider={rider}
                  pickupLabel={labels.pickupLabel}
                  wheelchairLabel={labels.wheelchair}
                  language={language}
                  index={index}
                  handleLabel={say(labels.dragRider, rider.name)}
                  removeLabel={say(labels.remove, rider.name)}
                  disabled={pending}
                  onRemove={() => remove(rider)}
                />
                {canAdd && !dragging ? (
                  <InsertRow
                    label={labels.addRiderHere}
                    choices={choices}
                    pick={pick}
                    disabled={pending}
                    onPick={(choice) => book(choice, index + 1)}
                  />
                ) : null}
              </SortableItem>
            ))}
          </SortableContent>
          <SortableOverlay>
            {({ value }) => {
              const rider = byId.get(String(value));
              return rider ? (
                <div className="flex min-h-10 items-center gap-3 rounded-lg border border-line bg-canvas px-3 shadow-lift">
                  <GripVertical
                    aria-hidden
                    className="size-4 text-ink-soft"
                  />
                  <PersonChip {...rider} />
                </div>
              ) : null;
            }}
          </SortableOverlay>
        </Sortable>
      ) : (
        <DetailList ordered>
          {shown.map((rider, index) => (
            <DetailListRow key={rider.id}>
              <span className="w-4 shrink-0 text-right text-ink-faint tabular-nums">
                {index + 1}
              </span>
              <PersonChip {...rider} />
              {rider.wheelchair ? (
                <WheelchairBikeBadge
                  label={labels.wheelchair}
                  iconOnly
                />
              ) : null}
              <Attendance rider={rider} />
              <Pickup
                place={rider.pickup}
                label={labels.pickupLabel}
                language={language}
              />
            </DetailListRow>
          ))}
        </DetailList>
      )}
      {shown.map((rider) =>
        rider.note?.trim() ? (
          <RiderNote
            key={rider.id}
            label={`${labels.note} · ${rider.name}`}
            note={rider.note.trim()}
          />
        ) : null,
      )}
      {walkUps.length ? (
        <div className="flex flex-col gap-1.25">
          <h3 className="text-xs font-medium text-ink-soft">
            {labels.walkUps}
          </h3>
          <DetailList>
            {walkUps.map((rider) => (
              <DetailListRow key={rider.id}>
                <PersonChip {...rider} />
                <Attendance rider={rider} />
              </DetailListRow>
            ))}
          </DetailList>
        </div>
      ) : null}
      {givenUp.length ? (
        <div className="flex flex-col gap-1.25">
          <h3 className="text-xs font-medium text-ink-soft">
            {labels.givenUp}
          </h3>
          <DetailList>
            {givenUp.map((rider) => (
              <DetailListRow
                key={rider.id}
                className="group/row"
              >
                <PersonChip {...rider} />
                {editable ? (
                  <RowRemoveButton
                    label={say(labels.remove, rider.name)}
                    disabled={pending}
                    onClick={() => remove(rider)}
                  />
                ) : null}
              </DetailListRow>
            ))}
          </DetailList>
        </div>
      ) : null}
    </DetailSection>
  );
}

/** Booked is the default and says only what was answered; every other standing shows. */
function Attendance({ rider }: { rider: Person }) {
  if (!rider.attendance || rider.attendance.value === "booked")
    return <AnswerBadge answer={rider.answer} />;
  return (
    <AttendanceBadge
      attendance={rider.attendance.value}
      label={rider.attendance.label}
      className="shrink-0"
    />
  );
}

function Pickup({
  place,
  label,
  language,
}: {
  place: string | null;
  label: string;
  language: Locale;
}) {
  if (!place) return null;
  return (
    <span
      className="max-w-1/2 min-w-0 truncate text-2sm text-ink-soft"
      title={formatMessage(label, { place }, language)}
    >
      {place}
    </span>
  );
}

function RiderRow({
  rider,
  pickupLabel,
  wheelchairLabel,
  language,
  index,
  handleLabel,
  removeLabel,
  disabled,
  onRemove,
}: {
  rider: Person;
  pickupLabel: string;
  wheelchairLabel: string;
  language: Locale;
  index: number;
  handleLabel: string;
  removeLabel: string;
  disabled: boolean;
  onRemove: () => void;
}) {
  return (
    <>
      <span className="relative flex w-4 shrink-0 justify-end">
        <span className="text-2sm text-ink-faint tabular-nums transition-opacity group-hover/row:opacity-0 group-has-[:focus-visible]/row:opacity-0 pointer-coarse:opacity-0">
          {index + 1}
        </span>
        <SortableItemHandle
          aria-label={handleLabel}
          className="absolute inset-y-0 -right-0.5 my-auto flex size-5 items-center justify-center rounded text-ink-soft opacity-0 transition-opacity group-hover/row:opacity-100 hover:text-ink focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ink focus-visible:outline-none pointer-coarse:opacity-100"
        >
          <GripVertical
            aria-hidden
            className="size-4"
          />
        </SortableItemHandle>
      </span>
      <PersonChip {...rider} />
      {rider.wheelchair ? (
        <WheelchairBikeBadge
          label={wheelchairLabel}
          iconOnly
        />
      ) : null}
      <Attendance rider={rider} />
      <Pickup
        place={rider.pickup}
        label={pickupLabel}
        language={language}
      />
      <RowRemoveButton
        label={removeLabel}
        disabled={disabled}
        onClick={onRemove}
      />
    </>
  );
}

function InsertRow({
  label,
  choices,
  pick,
  disabled,
  onPick,
}: {
  label: string;
  choices: PersonOption[];
  pick: PickStrings;
  disabled: boolean;
  onPick: (choice: PersonOption) => void;
}) {
  return (
    <div className="absolute inset-x-0 -bottom-2 z-10 h-4">
      <PersonPicker
        options={choices}
        onPick={onPick}
        strings={pick}
        align="start"
      >
        <button
          type="button"
          disabled={disabled}
          className="group/insert flex size-full items-center gap-2 px-3 opacity-0 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none data-[state=open]:opacity-100"
        >
          <span className="flex h-5 shrink-0 items-center gap-1 rounded-full border border-line bg-canvas px-2 text-xs text-ink-soft group-hover/insert:text-ink">
            <Plus
              aria-hidden
              className="size-3"
            />
            {label}
          </span>
          <span
            aria-hidden
            className="h-px flex-1 bg-ink-faint"
          />
        </button>
      </PersonPicker>
    </div>
  );
}
