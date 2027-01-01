import {
  Ban,
  Bike,
  CalendarClock,
  CalendarPlus,
  CircleCheck,
  CircleDashed,
  ClipboardPen,
  DoorOpen,
  Flag,
  ListOrdered,
  Pencil,
  RotateCcw,
  StickyNote,
  UserCheck,
  UserMinus,
  UserPlus,
  UserRoundMinus,
  UserRoundPlus,
  UserRoundX,
  UserX,
  type LucideIcon,
} from "lucide-react";
import type { rides } from "@/features/rides";
import {
  formatDateTime,
  formatList,
  formatTime,
  wordsLocale,
  type Locale,
} from "@/lib/format";
import type { RideHistoryStrings } from "@/features/rides/components/strings";
import type { Dictionary } from "@/lib/i18n";
import { formatMessage, sentenceCase } from "@/lib/i18n/format";
import {
  asRecord as record,
  asText as text,
  TimelineBubble,
  TimelineEntry,
  TimelineHeadline,
  TimelineList,
} from "../../../_components/timeline";
import {
  bookingSwitch,
  fieldsWithValues,
  type ValueField,
} from "./ride-history-values";

type Entry = Awaited<ReturnType<typeof rides.listRideLog>>[number];
type Labels = RideHistoryStrings;
type Field = keyof Labels["fields"];
type Json = Record<string, unknown>;

const ICON: Record<Entry["type"], LucideIcon> = {
  scheduled: CalendarPlus,
  rescheduled: CalendarClock,
  edited: Pencil,
  cancelled: Ban,
  trishawsChanged: Bike,
  pilotAssigned: UserPlus,
  pilotUnassigned: UserMinus,
  riderBooked: UserRoundPlus,
  riderRemoved: UserRoundMinus,
  rosterReordered: ListOrdered,
  note: StickyNote,
  seatConfirmed: CircleCheck,
  seatCancelled: UserRoundX,
  checkedIn: UserCheck,
  checkInUndone: CircleDashed,
  walkUpAdded: DoorOpen,
  walkUpRemoved: UserRoundMinus,
  pilotNoShow: UserX,
  completed: Flag,
  reopened: RotateCcw,
  debriefed: ClipboardPen,
};

/** Entries named by their roster row: a rider, or a walk-up who never was a member. */
const ON_THE_ROSTER: readonly Entry["type"][] = [
  "checkedIn",
  "checkInUndone",
  "walkUpAdded",
];

/** The facade logs every column it touched; people think in four things. */
const FIELD_OF: Record<string, Field> = {
  model: "model",
  title: "title",
  description: "description",
  capacity: "capacity",
  photos: "photos",
  locationName: "location",
  locationAddress: "location",
  latitude: "location",
  longitude: "location",
  destinationName: "destination",
  destinationAddress: "destination",
  destinationLatitude: "destination",
  destinationLongitude: "destination",
  requiredPilots: "requiredPilots",
  note: "note",
  announced: "announced",
};

const names = (value: unknown) =>
  Array.isArray(value)
    ? value.map((item) => text(record(item).name)).filter(Boolean)
    : [];

export function RideHistory({
  entries,
  viewerId,
  timeZone,
  labels,
  models,
  reasons,
  empty,
  notation,
  words,
}: {
  entries: Entry[];
  viewerId: string;
  timeZone: string;
  labels: Labels;
  models: Dictionary["calendar"]["models"];
  reasons: Dictionary["rides"]["reasons"];
  empty: string;
  notation: Locale;
  words: string;
}) {
  const now = new Date();
  const list = wordsLocale(words);
  const say = (template: string, values: Record<string, string> = {}) =>
    formatMessage(template, values, words);

  const span = (value: unknown) => {
    const window = record(value);
    const startsAt = text(window.startsAt);
    const endsAt = text(window.endsAt);
    if (!startsAt || !endsAt) return "";
    return `${formatDateTime(startsAt, notation, timeZone)}–${formatTime(endsAt, notation, timeZone)}`;
  };

  const shownValue = (field: ValueField, from: Json): string => {
    const value =
      field === "location"
        ? text(from.locationName) || text(from.locationAddress)
        : field === "destination"
          ? text(from.destinationName) || text(from.destinationAddress)
          : field === "model"
            ? (models[text(from.model) as keyof typeof models] ?? "")
            : field === "title"
              ? text(from.title)
              : field === "capacity"
                ? typeof from.capacity === "number"
                  ? String(from.capacity)
                  : ""
                : typeof from.requiredPilots === "number"
                  ? String(from.requiredPilots)
                  : "";
    return value || labels.nothing;
  };

  return (
    <TimelineList empty={empty}>
      {entries.map((entry) => {
        const payload = record(entry.payload);
        const actor = {
          who: entry.actor && entry.actor.id === viewerId ? "you" : "other",
          actor: entry.actor
            ? entry.actor.name || labels.unnamedMember
            : labels.someone,
        };
        const name =
          text(payload.name) ||
          (ON_THE_ROSTER.includes(entry.type)
            ? labels.formerRider
            : payload.name === "" && typeof payload.userId === "string"
              ? labels.unnamedMember
              : labels.formerMember);
        const self = entry.actor !== null && entry.actor.id === payload.userId;

        let sentence: string;
        let details: string[] = [];
        let bubble: string | null = null;

        switch (entry.type) {
          case "scheduled":
            sentence = say(
              payload.returnLegOf ? labels.scheduledReturn : labels.scheduled,
              actor,
            );
            details = [span(payload)].filter(Boolean);
            break;
          case "rescheduled":
            sentence = say(
              payload.withLegOf
                ? labels.rescheduledWithLeg
                : labels.rescheduled,
              actor,
            );
            details = [
              say(labels.change, {
                from: span(payload.from),
                to: span(payload.to),
              }),
            ];
            break;
          case "edited": {
            const changed = Array.isArray(payload.fields)
              ? payload.fields.map(text)
              : [];
            const fields = [
              ...new Set(
                changed.flatMap((field) =>
                  FIELD_OF[field] ? [FIELD_OF[field]] : [],
                ),
              ),
            ];
            const from = record(payload.from);
            const to = record(payload.to);
            const booking = bookingSwitch(changed, to);
            sentence = booking
              ? say(labels[booking], actor)
              : say(labels.edited, {
                  ...actor,
                  fields: formatList(
                    fields.map((field) => labels.fields[field]),
                    list,
                  ),
                });
            details = fieldsWithValues(fields, from, to).map((field) =>
              say(labels.change, {
                from: shownValue(field, from),
                to: shownValue(field, to),
              }),
            );
            break;
          }
          case "cancelled": {
            sentence = say(labels.cancelled, actor);
            const reason = text(payload.reasonCode);
            details =
              reason in reasons
                ? [reasons[reason as keyof typeof reasons]]
                : [];
            bubble = text(payload.note) || null;
            break;
          }
          case "trishawsChanged": {
            sentence = say(labels.trishawsChanged, actor);
            const added = names(payload.added);
            const removed = names(payload.removed);
            details = [
              added.length
                ? say(labels.trishawsAdded, {
                    names: formatList(added, list),
                  })
                : "",
              removed.length
                ? say(labels.trishawsRemoved, {
                    names: formatList(removed, list),
                  })
                : "",
            ].filter(Boolean);
            break;
          }
          case "pilotAssigned":
            sentence = self
              ? say(labels.pilotSignedUp, { name })
              : say(labels.pilotAssigned, { ...actor, name });
            break;
          case "pilotUnassigned":
            sentence =
              payload.leftChapter === true
                ? say(labels.pilotLeftChapter, { ...actor, name })
                : self
                  ? say(labels.pilotSteppedBack, { name })
                  : say(labels.pilotUnassigned, { ...actor, name });
            break;
          case "riderBooked":
            sentence = say(labels.riderBooked, { ...actor, name });
            break;
          case "riderRemoved":
            sentence = say(labels.riderRemoved, { ...actor, name });
            break;
          case "rosterReordered":
            sentence = say(labels.rosterReordered, actor);
            break;
          case "note":
            sentence = say(labels.note, actor);
            bubble = text(payload.text) || null;
            break;
          case "seatConfirmed":
            sentence = say(labels.seatConfirmed, { ...actor, name });
            break;
          case "seatCancelled":
            sentence = say(labels.seatCancelled, { ...actor, name });
            break;
          case "checkedIn":
            sentence = say(labels.checkedIn, { ...actor, name });
            break;
          case "checkInUndone":
            sentence = say(labels.checkInUndone, { ...actor, name });
            break;
          case "walkUpAdded":
            sentence = say(labels.walkUpAdded, { ...actor, name });
            break;
          case "walkUpRemoved":
            sentence = say(labels.walkUpRemoved, actor);
            break;
          case "pilotNoShow":
            sentence = say(
              payload.noShow === false
                ? labels.pilotShowed
                : labels.pilotNoShow,
              { ...actor, name },
            );
            break;
          case "completed":
            sentence = say(labels.completed, actor);
            details =
              typeof payload.riders === "number" &&
              typeof payload.noShows === "number"
                ? [
                    formatMessage(
                      labels.completedTally,
                      { riders: payload.riders, noShows: payload.noShows },
                      words,
                    ),
                  ]
                : [];
            break;
          case "reopened":
            sentence = say(labels.reopened, actor);
            break;
          case "debriefed":
            sentence = say(labels.debriefed, actor);
            break;
        }

        return (
          <TimelineEntry
            key={entry.id}
            icon={ICON[entry.type]}
          >
            <TimelineHeadline
              sentence={sentenceCase(sentence, words)}
              at={entry.createdAt}
              notation={notation}
              words={words}
              now={now}
              timeZone={timeZone}
            />
            {details.map((line, index) => (
              <p
                key={`${index}:${line}`}
                className="text-2sm text-ink-soft tabular-nums"
              >
                {line}
              </p>
            ))}
            {bubble ? <TimelineBubble>{bubble}</TimelineBubble> : null}
          </TimelineEntry>
        );
      })}
    </TimelineList>
  );
}
