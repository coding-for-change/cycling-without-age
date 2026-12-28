import {
  AppWindow,
  ArrowRightLeft,
  CircleCheck,
  CircleX,
  Globe,
  GraduationCap,
  Handshake,
  Inbox,
  KeyRound,
  Lock,
  LockOpen,
  Mail,
  MapPinned,
  Pencil,
  Send,
  ShieldCheck,
  ShieldMinus,
  Trash2,
  UserMinus,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { PersonAvatar } from "@/components/person-avatar";
import type { ActivityType } from "@/lib/activity";
import { avatarSeed, avatarSvg } from "@/lib/avatar";
import type { Locale } from "@/lib/format";
import { formatMessage } from "@/lib/i18n/format";
import { hasLocale, LOCALE_LABELS } from "@/lib/i18n/locales";
import {
  payloadStrings,
  TimelineBubble,
  TimelineEntry,
  TimelineHeadline,
  TimelineList,
} from "./timeline";

export type FeedEvent = {
  id: string;
  type: ActivityType;
  actorUserId: string | null;
  actor: { name: string; email: string } | null;
  payload: unknown;
  createdAt: Date;
};

export type HistoryLabels = Record<ActivityType, string> & {
  you: string;
  someone: string;
  change: string;
  nothing: string;
  templates: Record<string, string>;
  fields: Record<string, string>;
  embedValues: Record<string, string>;
};

const embedValue = (field: string, value: string, labels: HistoryLabels) => {
  const words = labels.embedValues;
  if (field === "locale")
    return hasLocale(value) ? LOCALE_LABELS[value].name : words.browser;
  if (field === "showPastPhotos")
    return value === "true" ? words.on : words.off;
  return field === "layout" ? (words[value] ?? value) : value;
};

const ICON: Record<ActivityType, LucideIcon> = {
  applicationSubmitted: Inbox,
  applicationApproved: CircleCheck,
  applicationRejected: CircleX,
  roleGranted: ShieldCheck,
  roleRevoked: ShieldMinus,
  memberRemoved: UserMinus,
  emailSent: Mail,
  countryAdminAppointed: Globe,
  countryAdminRemoved: Globe,
  accountCreated: UserPlus,
  invited: Send,
  accountClaimed: KeyRound,
  accountSuspended: Lock,
  accountReinstated: LockOpen,
  chapterCreated: MapPinned,
  chapterUpdated: Pencil,
  chapterDeleted: Trash2,
  countryDeleted: Trash2,
  trainingPassed: GraduationCap,
  trainingExemptionGranted: ShieldCheck,
  trainingExemptionRevoked: ShieldMinus,
  inPersonTrainingConfirmed: Handshake,
  riderHandedOver: ArrowRightLeft,
  superadminGranted: ShieldCheck,
  superadminRemoved: ShieldMinus,
  embedCreated: AppWindow,
  embedUpdated: Pencil,
  embedDeleted: Trash2,
};

export function ActivityFeed({
  events,
  viewerId,
  labels,
  empty,
  notation,
  words,
  timeZone,
}: {
  events: FeedEvent[];
  viewerId: string;
  labels: HistoryLabels;
  empty: string;
  notation: Locale;
  words: string;
  timeZone: string;
}) {
  const now = new Date();

  return (
    <TimelineList empty={empty}>
      {events.map((event) => {
        const stored = payloadStrings(event.payload);
        const payload =
          event.type === "embedUpdated"
            ? {
                ...stored,
                from: embedValue(stored.field, stored.from, labels),
                to: embedValue(stored.field, stored.to, labels),
              }
            : stored;
        const self = Boolean(
          event.actorUserId && event.actorUserId === viewerId,
        );
        const actor = self ? labels.you : (event.actor?.name ?? labels.someone);
        const template =
          labels.templates[payload.template] ?? labels.templates.approval;
        const field = labels.fields[payload.field] ?? payload.field ?? "";
        const changed = "from" in payload || "to" in payload;

        return (
          <TimelineEntry
            key={event.id}
            icon={ICON[event.type]}
            marker={
              event.actorUserId ? (
                <PersonAvatar
                  svg={avatarSvg(
                    event.actor
                      ? avatarSeed(event.actor.email)
                      : event.actorUserId,
                  )}
                  className="size-4"
                />
              ) : undefined
            }
          >
            <TimelineHeadline
              sentence={formatMessage(
                labels[event.type],
                {
                  name: "",
                  rider: "",
                  previous: "",
                  next: "",
                  riderGone: "yes",
                  previousGone: "yes",
                  nextGone: "yes",
                  direction: "out",
                  ...payload,
                  actor,
                  template,
                  field,
                  self: self ? "yes" : "no",
                },
                words,
              )}
              at={event.createdAt}
              notation={notation}
              words={words}
              now={now}
              timeZone={timeZone}
            />
            {payload.note ? (
              <TimelineBubble>{payload.note}</TimelineBubble>
            ) : null}
            {changed ? (
              <TimelineBubble tone="muted">
                {formatMessage(
                  labels.change,
                  {
                    from: payload.from || labels.nothing,
                    to: payload.to || labels.nothing,
                  },
                  words,
                )}
              </TimelineBubble>
            ) : null}
          </TimelineEntry>
        );
      })}
    </TimelineList>
  );
}
