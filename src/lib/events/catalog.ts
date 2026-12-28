import { z } from "zod";

import { chapterRole } from "@/lib/access";
import { RIDE_CANCELLATION_REASONS } from "@/lib/ride-cancellation";

const rideScope = {
  rideId: z.string().min(1),
  chapterId: z.string().min(1),
  actorUserId: z.string().min(1).nullable(),
};

const rideReasons = z.enum(RIDE_CANCELLATION_REASONS);

/**
 * Set when one change reaches both legs of a round trip. The way there leads
 * and its notification speaks for both; the way back follows and says nothing,
 * so nobody hears about one trip twice. Older events carry no pair.
 */
const ridePair = z
  .object({
    role: z.enum(["lead", "follow"]),
    otherRideId: z.string().min(1),
  })
  .nullable()
  .default(null);

export const eventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("pilotApplication.decided"),
    applicationId: z.string().min(1),
    chapterId: z.string().min(1),
    userId: z.string().min(1),
    actorUserId: z.string().min(1),
    approved: z.boolean(),
    note: z.string().nullable(),
  }),
  z.object({
    type: z.literal("pilotApplication.submitted"),
    applicationId: z.string().min(1),
    chapterId: z.string().min(1),
    userId: z.string().min(1),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("member.invited"),
    chapterId: z.string().min(1),
    userId: z.string().min(1),
    actorUserId: z.string().min(1),
    roles: z.array(chapterRole).min(1),
  }),
  z.object({
    type: z.literal("member.roleChanged"),
    chapterId: z.string().min(1),
    userId: z.string().min(1),
    actorUserId: z.string().min(1),
    change: z.enum(["promote", "demote", "remove"]),
    roles: z.array(chapterRole),
  }),
  z.object({
    type: z.literal("chapter.memberJoined"),
    chapterId: z.string().min(1),
    userId: z.string().min(1),
    actorUserId: z.string().min(1).nullable(),
  }),
  z.object({
    type: z.literal("user.onboarded"),
    userId: z.string().min(1),
    chapterId: z.string().min(1).nullable(),
    role: z.enum(["pilot", "passenger"]),
  }),
  z.object({
    type: z.literal("chat.messageSent"),
    conversationId: z.string().min(1),
    messageId: z.string().min(1),
    seq: z.number().int().min(1),
    actorUserId: z.string().min(1),
    chapterId: z.string().min(1).nullable(),
  }),
  z.object({
    type: z.literal("countryAdmin.appointed"),
    countryId: z.string().min(1),
    userId: z.string().min(1),
    actorUserId: z.string().min(1),
    viaInvite: z.boolean().default(false),
  }),
  z.object({
    type: z.literal("countryAdmin.removed"),
    countryId: z.string().min(1),
    userId: z.string().min(1),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("adminInvite.created"),
    inviteId: z.string().min(1),
    kind: z.enum(["superadmin", "countryAdmin"]),
    countryId: z.string().min(1).nullable(),
    userId: z.string().min(1),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("superadmin.granted"),
    inviteId: z.string().min(1),
    userId: z.string().min(1),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("superadmin.removed"),
    userId: z.string().min(1),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("trishaw.damageReported"),
    damageId: z.string().min(1),
    trishawId: z.string().min(1),
    poolCountryId: z.string().min(1).nullable(),
    reachingChapterIds: z.array(z.string().min(1)),
    chapterId: z.string().min(1).nullable(),
    actorUserId: z.string().min(1),
    grounding: z.boolean(),
    affectedRideIds: z.array(z.string().min(1)),
  }),
  z.object({
    type: z.literal("pool.accessRequested"),
    membershipId: z.string().min(1),
    poolId: z.string().min(1),
    countryId: z.string().min(1),
    chapterId: z.string().min(1),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("pool.accessDecided"),
    membershipId: z.string().min(1),
    poolId: z.string().min(1),
    chapterId: z.string().min(1),
    actorUserId: z.string().min(1),
    approved: z.boolean(),
    note: z.string().nullable(),
  }),
  z.object({
    type: z.literal("ride.scheduled"),
    ...rideScope,
    returnLegId: z.string().min(1).nullable(),
    /** Scheduled from this Ride Request, which the ride's listener links. */
    requestId: z.string().min(1).nullable().default(null),
  }),
  z.object({
    type: z.literal("ride.rescheduled"),
    ...rideScope,
    changes: z.array(z.enum(["time", "location", "destination"])).min(1),
    pair: ridePair,
  }),
  z.object({
    type: z.literal("ride.cancelled"),
    ...rideScope,
    reasonCode: rideReasons,
    pair: ridePair,
  }),
  z.object({
    type: z.literal("ride.deleted"),
    ...rideScope,
  }),
  z.object({
    type: z.literal("ride.pilotAssigned"),
    ...rideScope,
    userId: z.string().min(1),
    self: z.boolean(),
    pair: ridePair,
  }),
  z.object({
    type: z.literal("ride.pilotUnassigned"),
    ...rideScope,
    userId: z.string().min(1),
    self: z.boolean(),
    pair: ridePair,
  }),
  z.object({
    type: z.literal("ride.riderBooked"),
    ...rideScope,
    passengerId: z.string().min(1),
    pair: ridePair,
    /** Booked by scheduling this Ride Request, whose own message tells the requester. */
    requestId: z.string().min(1).nullable().default(null),
  }),
  z.object({
    type: z.literal("ride.opened"),
    ...rideScope,
    pair: ridePair,
    /** The pilot whose leaving reopened the ride is not asked to come back. */
    exceptUserId: z.string().min(1).nullable().default(null),
  }),
  z.object({
    type: z.literal("ride.understaffed"),
    ...rideScope,
    assigned: z.number().int().min(0),
    required: z.number().int().min(1),
    pair: ridePair,
  }),
  z.object({
    type: z.literal("ride.announced"),
    ...rideScope,
  }),
  z.object({
    type: z.literal("ride.riderRemoved"),
    ...rideScope,
    passengerId: z.string().min(1),
    /** The rider's own account gave the seat up, rather than the chapter. */
    self: z.boolean().default(false),
    /** Nobody is left to ride: the chapter may want to cancel (5B-b). */
    rosterNowEmpty: z.boolean().default(false),
    pair: ridePair,
  }),
  z.object({
    type: z.literal("ride.rosterRefilled"),
    ...rideScope,
    passengerId: z.string().min(1),
  }),
  z.object({
    type: z.literal("ride.riderReminderDue"),
    ...rideScope,
    pair: ridePair,
  }),
  z.object({
    type: z.literal("ride.volunteerReminderDue"),
    ...rideScope,
    pair: ridePair,
  }),
  z.object({
    type: z.literal("ride.noDemand"),
    ...rideScope,
    pair: ridePair,
  }),
  z.object({
    type: z.literal("ride.completed"),
    ...rideScope,
    riders: z.number().int().min(0),
    noShows: z.number().int().min(0),
  }),
  z.object({
    type: z.literal("ride.reopened"),
    ...rideScope,
  }),
  z.object({
    type: z.literal("care.requested"),
    requestId: z.string().min(1),
    chapterId: z.string().min(1),
    userId: z.string().min(1),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("care.decided"),
    requestId: z.string().min(1),
    chapterId: z.string().min(1),
    actorUserId: z.string().min(1),
    requestedByUserId: z.string().min(1).nullable(),
    accepted: z.boolean(),
  }),
  z.object({
    type: z.literal("care.invited"),
    chapterId: z.string().min(1),
    userId: z.string().min(1),
    actorUserId: z.string().min(1),
    passengerId: z.string().min(1),
  }),
  z.object({
    type: z.literal("care.linked"),
    requestId: z.string().min(1),
    chapterId: z.string().min(1),
    userId: z.string().min(1),
    actorUserId: z.string().min(1),
    passengerId: z.string().min(1),
  }),
  z.object({
    type: z.literal("trainingVideo.uploaded"),
    videoId: z.string().min(1),
    revision: z.number().int().min(1),
    chapterId: z.string().min(1).nullable(),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("trainingVideo.posterRequested"),
    videoId: z.string().min(1),
    revision: z.number().int().min(1),
    seconds: z.number().min(0),
    chapterId: z.string().min(1).nullable(),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("training.coursePassed"),
    userId: z.string().min(1),
    courseId: z.string().min(1),
    familyId: z.string().min(1),
    attemptId: z.string().min(1).nullable(),
    chapterId: z.string().min(1).nullable(),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("training.exemptionGranted"),
    userId: z.string().min(1),
    familyId: z.string().min(1).nullable(),
    reason: z.enum(["experienced", "manual", "migration"]),
    chapterId: z.string().min(1).nullable(),
    actorUserId: z.string().min(1).nullable(),
  }),
  z.object({
    type: z.literal("training.exemptionRevoked"),
    userId: z.string().min(1),
    familyId: z.string().min(1).nullable(),
    chapterId: z.string().min(1).nullable(),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("trainingVideo.deleted"),
    videoId: z.string().min(1),
    mediaKey: z.string().min(1),
    sourceKey: z.string().min(1),
    uploadId: z.string().min(1).nullable(),
    chapterId: z.string().min(1).nullable(),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("rideRequest.submitted"),
    requestId: z.string().min(1),
    chapterId: z.string().min(1),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("rideRequest.scheduled"),
    requestId: z.string().min(1),
    chapterId: z.string().min(1),
    actorUserId: z.string().min(1).nullable(),
    requesterUserId: z.string().min(1).nullable(),
    rideId: z.string().min(1),
    returnLegId: z.string().min(1).nullable(),
  }),
  z.object({
    type: z.literal("rideRequest.declined"),
    requestId: z.string().min(1),
    chapterId: z.string().min(1),
    actorUserId: z.string().min(1),
    requesterUserId: z.string().min(1).nullable(),
  }),
  z.object({
    type: z.literal("rideRequest.withdrawn"),
    requestId: z.string().min(1),
    chapterId: z.string().min(1),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("rider.handedOver"),
    passengerId: z.string().min(1),
    chapterId: z.string().min(1),
    actorUserId: z.string().min(1),
    fromUserId: z.string().min(1),
    toUserId: z.string().min(1),
    /** The account was set up for this, and its invitation tells it already. */
    invited: z.boolean().default(false),
  }),
  z.object({
    type: z.literal("report.submitted"),
    reportId: z.string().min(1),
    chapterId: z.string().min(1).nullable(),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("report.decided"),
    reportId: z.string().min(1),
    outcome: z.enum(["kept", "removed"]),
    chapterId: z.string().min(1).nullable(),
    actorUserId: z.string().min(1),
    /** Who they are stays in the report, so it is forgotten with the report. */
    tellReporter: z.boolean(),
    tellReported: z.boolean(),
  }),
  z.object({
    type: z.literal("account.suspended"),
    userId: z.string().min(1),
    actorUserId: z.string().min(1),
  }),
  z.object({
    type: z.literal("account.reinstated"),
    userId: z.string().min(1),
    actorUserId: z.string().min(1),
  }),
]);

export type DomainEvent = z.infer<typeof eventSchema>;
export type EventType = DomainEvent["type"];

export const eventTypes: EventType[] = eventSchema.options.map(
  (option) => option.shape.type.value,
);
export type EventOf<K extends EventType> = Extract<DomainEvent, { type: K }>;

export type Envelope<K extends EventType = EventType> = {
  id: string;
  event: EventOf<K>;
};
