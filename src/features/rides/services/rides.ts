import { prisma } from "@/lib/prisma";
import { fullName } from "@/lib/utils";
import { Prisma, type $Enums } from "@/generated/prisma/client";

const pickupColumns = {
  residence: true,
  address: true,
  latitude: true,
  longitude: true,
} as const;

const riderPickup = {
  ...pickupColumns,
  user: { select: pickupColumns },
} as const;

/**
 * A seat its rider gave up stays on the roster for the statistics (Report 2:
 * signed up, completed, no-show), but it no longer takes a place, opens the
 * ride's chat or shows on anyone's agenda.
 */
export const ACTIVE_SEAT = {
  attendance: { not: "cancelled" },
} satisfies Prisma.RideRosterEntryWhereInput;

const activeRoster = { where: ACTIVE_SEAT } as const;

/**
 * What every calendar surface renders. Kept in one place so the week grid, the
 * trishaw timeline and the two agendas cannot drift into different shapes.
 */
const answerColumns = {
  answerRequested: true,
  answer: true,
} satisfies Prisma.RideRosterEntrySelect;

const calendarSelect = {
  id: true,
  chapterId: true,
  model: true,
  status: true,
  startsAt: true,
  endsAt: true,
  title: true,
  capacity: true,
  requiredPilots: true,
  locationName: true,
  locationAddress: true,
  destinationName: true,
  destinationAddress: true,
  cancelledAt: true,
  completedAt: true,
  chapter: {
    select: {
      id: true,
      name: true,
      timeZone: true,
      countryId: true,
      address: true,
      latitude: true,
      longitude: true,
    },
  },
  photos: {
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { fileId: true, position: true },
  },
  trishaws: {
    orderBy: { trishaw: { name: "asc" } },
    select: {
      trishaw: {
        select: {
          id: true,
          name: true,
          status: true,
          type: { select: { id: true, name: true } },
        },
      },
    },
  },
  assignments: {
    select: {
      role: true,
      user: { select: { id: true, name: true, email: true, image: true } },
    },
  },
  _count: { select: { roster: activeRoster } },
} satisfies Prisma.RideSelect;

export type RideCalendarRow = Prisma.RideGetPayload<{
  select: typeof calendarSelect;
}>;

/**
 * Pilots as members see them: who, never how to reach them. An email address
 * is the admin's to see; the contact exchange on match (PR 5) adds a phone
 * number deliberately, not an address by accident.
 */
function memberAssignments() {
  return {
    orderBy: { createdAt: "asc" },
    select: {
      role: true,
      user: { select: { id: true, name: true, image: true } },
    },
  } satisfies Prisma.Ride$assignmentsArgs;
}

/**
 * What an assigned pilot sees on top of the shared shape. The RFP's
 * contact-detail exchange on match runs both ways — the client gets the pilot's
 * name, the pilot gets the client's (`04-ride-models.md` §7) — and a pilot
 * deciding whether a ride suits them needs to know who they would be riding
 * with, which is the whole of the request.
 *
 * Deliberately NOT folded into `calendarSelect`: `/passenger` reads that shape
 * too, and on a ride with more than one rider, one rider's manager must not
 * learn the other riders' names.
 */
const pilotSelect = {
  ...calendarSelect,
  assignments: memberAssignments(),
  roster: {
    where: ACTIVE_SEAT,
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      guestName: true,
      passenger: {
        select: {
          id: true,
          userId: true,
          firstName: true,
          lastName: true,
          ...riderPickup,
        },
      },
    },
  },
} satisfies Prisma.RideSelect;

export type PilotRideRow = Prisma.RideGetPayload<{
  select: typeof pilotSelect;
}>;

/**
 * What a rider's account sees in a list: the shared shape with the pilots'
 * names but not their email addresses, and a rider count but no other riders.
 */
const passengerSelect = {
  ...calendarSelect,
  assignments: memberAssignments(),
} satisfies Prisma.RideSelect;

export type PassengerRideRow = Prisma.RideGetPayload<{
  select: typeof passengerSelect;
}>;

const otherLeg = {
  select: { id: true, startsAt: true, endsAt: true, status: true },
} satisfies Prisma.Ride$returnLegArgs;

const legPlaces = {
  latitude: true,
  longitude: true,
  destinationLatitude: true,
  destinationLongitude: true,
} satisfies Prisma.RideSelect;

const otherLegWithPlaces = {
  select: { ...otherLeg.select, ...legPlaces },
} satisfies Prisma.Ride$returnLegArgs;

/**
 * What a member's detail page adds to the list shape. The note is for pilots
 * and the cancellation note is the admins' own words, so neither is here; a
 * cancelled ride is explained by its reason code.
 */
const memberDetail = {
  description: true,
  ...legPlaces,
  cancellationReasonCode: true,
  returnLeg: otherLeg,
  returnLegOf: otherLeg,
} satisfies Prisma.RideSelect;

const pilotDetailSelect = {
  ...pilotSelect,
  ...memberDetail,
  returnLeg: otherLegWithPlaces,
  returnLegOf: otherLegWithPlaces,
  note: true,
  roster: {
    where: ACTIVE_SEAT,
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      guestName: true,
      attendance: true,
      ...answerColumns,
      passenger: {
        select: {
          id: true,
          userId: true,
          managedByUserId: true,
          firstName: true,
          lastName: true,
          needsWheelchairBike: true,
          note: true,
          ...pickupColumns,
          user: { select: { phoneNumber: true, ...pickupColumns } },
          managedBy: { select: { name: true, phoneNumber: true } },
        },
      },
    },
  },
} satisfies Prisma.RideSelect;

export type PilotRideDetailRow = Prisma.RideGetPayload<{
  select: typeof pilotDetailSelect;
}>;

/** Only the riders this account manages, never the others on the same ride. */
const passengerDetailSelect = (passengerIds: string[]) =>
  ({
    ...passengerSelect,
    ...memberDetail,
    announced: true,
    assignments: {
      ...memberAssignments(),
      select: {
        role: true,
        user: {
          select: { id: true, name: true, image: true, phoneNumber: true },
        },
      },
    },
    roster: {
      where: { passengerId: { in: passengerIds }, ...ACTIVE_SEAT },
      orderBy: { position: "asc" },
      select: {
        id: true,
        attendance: true,
        ...answerColumns,
        passenger: { select: { id: true, firstName: true, lastName: true } },
      },
    },
  }) satisfies Prisma.RideSelect;

export type PassengerRideDetailRow = Prisma.RideGetPayload<{
  select: ReturnType<typeof passengerDetailSelect>;
}>;

/**
 * Overlap, not containment: a ride that starts before the window and ends
 * inside it still occupies the window and must be drawn.
 */
const overlapping = (from: Date, to: Date) => ({
  startsAt: { lt: to },
  endsAt: { gt: from },
});

const upcomingFrom = (now: Date) =>
  ({
    status: "scheduled",
    endsAt: { gt: now },
  }) satisfies Prisma.RideWhereInput;

export const findRidesInRange = (chapterIds: string[], from: Date, to: Date) =>
  prisma.ride.findMany({
    where: { chapterId: { in: chapterIds }, ...overlapping(from, to) },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    select: calendarSelect,
  });

/**
 * A `Member.role` is a comma-separated list of `admin`, `pilot` and
 * `passenger`, and only one of those contains "pilot". Revoking the role
 * rewrites the list and leaves the assignment rows, so the role is checked
 * here, not only the membership.
 */
const PILOT_ROLE = {
  role: { contains: "pilot" },
} satisfies Prisma.MemberWhereInput;

const stillPiloting = (userId: string) =>
  ({ userId, ...PILOT_ROLE }) satisfies Prisma.MemberWhereInput;

/**
 * Current membership is required as well as the assignment: removing someone
 * from a chapter deletes only their `member` row, so their `RideAssignment`
 * rows outlive it. Without this clause a removed pilot would keep reading that
 * chapter's rides — location, trishaw and roster size included.
 */
const pilotRideWhere = (userId: string) =>
  ({
    assignments: { some: { userId } },
    chapter: { members: { some: stillPiloting(userId) } },
  }) satisfies Prisma.RideWhereInput;

export const findRidesForPilot = (userId: string, from: Date, to: Date) =>
  prisma.ride.findMany({
    where: { ...pilotRideWhere(userId), ...overlapping(from, to) },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    select: pilotSelect,
  });

const passengerRideWhere = (passengerIds: string[]) =>
  ({
    roster: { some: { passengerId: { in: passengerIds }, ...ACTIVE_SEAT } },
  }) satisfies Prisma.RideWhereInput;

export const findRidesForPassengers = (
  passengerIds: string[],
  from: Date,
  to: Date,
) =>
  prisma.ride.findMany({
    where: { ...passengerRideWhere(passengerIds), ...overlapping(from, to) },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    select: passengerSelect,
  });

export type Side = "upcoming" | "past";

/** A ride still running is upcoming; the past runs newest first. */
const side = (now: Date, which: Side) =>
  which === "upcoming"
    ? {
        where: { endsAt: { gt: now } },
        orderBy: [{ startsAt: "asc" as const }, { id: "asc" as const }],
      }
    : {
        where: { endsAt: { lte: now } },
        orderBy: [{ startsAt: "desc" as const }, { id: "desc" as const }],
      };

export const findPilotRidesOn = (
  userId: string,
  now: Date,
  which: Side,
  take: number,
) =>
  prisma.ride.findMany({
    where: { ...pilotRideWhere(userId), ...side(now, which).where },
    orderBy: side(now, which).orderBy,
    select: pilotSelect,
    take,
  });

export const findPassengerRidesOn = (
  passengerIds: string[],
  now: Date,
  which: Side,
  take: number,
) =>
  prisma.ride.findMany({
    where: { ...passengerRideWhere(passengerIds), ...side(now, which).where },
    orderBy: side(now, which).orderBy,
    select: passengerSelect,
    take,
  });

/**
 * Of these people, who still holds the pilot role in which chapter — as
 * `chapterId:userId` keys. Assignments outlive the role, so a crew list asks.
 */
export const findStillPiloting = async (
  chapterIds: string[],
  userIds: string[],
  db: Prisma.TransactionClient = prisma,
) =>
  new Set(
    (
      await db.member.findMany({
        where: {
          organizationId: { in: chapterIds },
          userId: { in: userIds },
          ...PILOT_ROLE,
        },
        select: { organizationId: true, userId: true },
      })
    ).map((member) => `${member.organizationId}:${member.userId}`),
  );

export const findRideIdForPilot = (rideId: string, userId: string) =>
  prisma.ride.findFirst({
    where: { id: rideId, ...pilotRideWhere(userId) },
    select: { id: true },
  });

/** Only a pilot still on the ride: one marked as never having come is not. */
const runningPilotWhere = (userId: string) =>
  ({
    assignments: {
      some: { userId, role: "pilot", attendance: { not: "noShow" } },
    },
    chapter: { members: { some: stillPiloting(userId) } },
  }) satisfies Prisma.RideWhereInput;

export const findRideIdForRunningPilot = (rideId: string, userId: string) =>
  prisma.ride.findFirst({
    where: { id: rideId, ...runningPilotWhere(userId) },
    select: { id: true },
  });

export const findRideIdForPassengers = (
  rideId: string,
  passengerIds: string[],
) =>
  prisma.ride.findFirst({
    where: { id: rideId, ...passengerRideWhere(passengerIds) },
    select: { id: true },
  });

export const findRideForPilot = (rideId: string, userId: string) =>
  prisma.ride.findFirst({
    where: { id: rideId, ...pilotRideWhere(userId) },
    select: pilotDetailSelect,
  });

export const findRideForPassengers = (rideId: string, passengerIds: string[]) =>
  prisma.ride.findFirst({
    where: { id: rideId, ...passengerRideWhere(passengerIds) },
    select: passengerDetailSelect(passengerIds),
  });

export const findRideFacts = (rideId: string) =>
  prisma.ride.findUnique({
    where: { id: rideId },
    select: {
      title: true,
      model: true,
      status: true,
      startsAt: true,
      endsAt: true,
      locationName: true,
      destinationName: true,
      ...legPlaces,
      returnLeg: { select: { id: true, ...legPlaces } },
      returnLegOf: { select: { id: true, ...legPlaces } },
      chapter: { select: { name: true, timeZone: true } },
    },
  });

/**
 * Who a change to this ride concerns: its pilots and whoever manages its
 * riders. An assignment outlives the pilot role and the membership it came
 * with, so only pilots who still hold the role in the ride's chapter count.
 */
export const findRideParticipants = (rideId: string) =>
  prisma.ride.findUnique({
    where: { id: rideId },
    select: {
      chapterId: true,
      assignments: {
        where: {
          user: {
            members: {
              some: {
                ...PILOT_ROLE,
                organization: { rides: { some: { id: rideId } } },
              },
            },
          },
        },
        select: { userId: true },
      },
      roster: {
        where: { passengerId: { not: null } },
        select: {
          attendance: true,
          passenger: { select: { managedByUserId: true, userId: true } },
        },
      },
    },
  });

/**
 * What a subscribed calendar is told: when and where. A feed leaves the app for
 * whichever provider the reader's calendar lives with, so no rider is read at
 * all, and `assignments` only answers whether the reader is a pilot here.
 */
const feedSelect = (userId: string) =>
  ({
    id: true,
    chapterId: true,
    model: true,
    announced: true,
    status: true,
    startsAt: true,
    endsAt: true,
    updatedAt: true,
    locationName: true,
    locationAddress: true,
    assignments: { where: { userId }, select: { role: true } },
  }) satisfies Prisma.RideSelect;

export type RideFeedRow = Prisma.RideGetPayload<{
  select: ReturnType<typeof feedSelect>;
}>;

export type FeedAudience = {
  /** Chapters whose rides the reader may see as their pilot. */
  pilotChapterIds: string[];
  /** Riders the reader manages, and the reader as a rider. */
  passengerIds: string[];
};

/** One slice of a feed: `endedBy` keeps a past slice clear of the rides still running. */
export type FeedSlice = { take: number; latestFirst?: boolean; endedBy?: Date };

/**
 * The union of `/pilot` and `/passenger` in one query. Who counts as a pilot
 * where is membership's question, answered before this runs; here it is only
 * a list of chapters the assignment must fall in.
 */
export const findRidesForCalendarFeed = (
  userId: string,
  { pilotChapterIds, passengerIds }: FeedAudience,
  from: Date,
  to: Date,
  { take, latestFirst = false, endedBy }: FeedSlice,
) =>
  prisma.ride.findMany({
    where: {
      startsAt: { lt: to },
      endsAt: endedBy ? { gt: from, lte: endedBy } : { gt: from },
      OR: [
        ...(pilotChapterIds.length
          ? [
              {
                assignments: { some: { userId } },
                chapterId: { in: pilotChapterIds },
              },
            ]
          : []),
        ...(passengerIds.length ? [passengerRideWhere(passengerIds)] : []),
      ],
    },
    orderBy: latestFirst
      ? [{ startsAt: "desc" }, { id: "desc" }]
      : [{ startsAt: "asc" }, { id: "asc" }],
    take,
    select: feedSelect(userId),
  });

export const findRideById = (
  id: string,
  db: Prisma.TransactionClient = prisma,
) => db.ride.findUnique({ where: { id }, select: calendarSelect });

export const findRideScope = (id: string) =>
  prisma.ride.findUnique({
    where: { id },
    select: {
      id: true,
      chapterId: true,
      trishaws: { select: { trishawId: true } },
    },
  });

/**
 * Committing equipment is check-then-write, and two schedulers can both pass
 * the check before either writes. MySQL has no exclusion constraint that could
 * express "no overlapping window for this trishaw", and `UNIQUE(rideId,
 * trishawId)` only stops the same bike being listed twice on one ride — so the
 * trishaw rows are locked `FOR UPDATE` inside the transaction. A second booking
 * for the same bike waits there, and then sees the first one's reservation.
 * The caller owns the transaction; this must run inside it, before the write.
 */
export async function conflictsUnderLock(
  tx: Prisma.TransactionClient,
  trishawIds: string[],
  windows: { startsAt: Date; endsAt: Date }[],
  exceptRideIds: string[] = [],
) {
  if (!trishawIds.length || !windows.length) return [];

  await tx.$queryRaw(
    Prisma.sql`SELECT \`id\` FROM \`trishaw\` WHERE \`id\` IN (${Prisma.join(
      trishawIds,
    )}) FOR UPDATE`,
  );

  return findReservations(trishawIds, windows, exceptRideIds, tx);
}

export const findReservations = async (
  trishawIds: string[],
  windows: { startsAt: Date; endsAt: Date }[],
  exceptRideIds: string[],
  db: Prisma.TransactionClient = prisma,
) =>
  !trishawIds.length || !windows.length
    ? []
    : db.rideTrishaw.findMany({
        where: {
          trishawId: { in: trishawIds },
          ride: occupying(windows, exceptRideIds),
        },
        select: { trishawId: true, rideId: true },
      });

type Window = { startsAt: Date; endsAt: Date };

const occupying = (windows: Window[], exceptRideIds: string[]) =>
  ({
    status: { not: "cancelled" },
    ...(windows.length === 1
      ? overlapping(windows[0].startsAt, windows[0].endsAt)
      : {
          OR: windows.map((window) =>
            overlapping(window.startsAt, window.endsAt),
          ),
        }),
    ...(exceptRideIds.length ? { id: { notIn: exceptRideIds } } : {}),
  }) satisfies Prisma.RideWhereInput;

const LOCKABLE = {
  user: Prisma.sql`\`user\``,
  passenger: Prisma.sql`\`passenger\``,
};

const lockRows = async (
  tx: Prisma.TransactionClient,
  table: keyof typeof LOCKABLE,
  ids: string[],
) => {
  if (!ids.length) return;
  await tx.$queryRaw(
    Prisma.sql`SELECT \`id\` FROM ${LOCKABLE[table]} WHERE \`id\` IN (${Prisma.join(
      [...new Set(ids)].sort(),
    )}) ORDER BY \`id\` FOR UPDATE`,
  );
};

export const lockPilots = (tx: Prisma.TransactionClient, userIds: string[]) =>
  lockRows(tx, "user", userIds);

export const lockRiders = (
  tx: Prisma.TransactionClient,
  passengerIds: string[],
) => lockRows(tx, "passenger", passengerIds);

export const findPilotCommitments = async (
  userIds: string[],
  windows: Window[],
  exceptRideIds: string[],
  db: Prisma.TransactionClient = prisma,
) =>
  !userIds.length || !windows.length
    ? []
    : db.rideAssignment.findMany({
        where: {
          userId: { in: userIds },
          ride: occupying(windows, exceptRideIds),
        },
        select: { userId: true, rideId: true },
      });

export const findRiderCommitments = async (
  passengerIds: string[],
  windows: Window[],
  exceptRideIds: string[],
  db: Prisma.TransactionClient = prisma,
) =>
  !passengerIds.length || !windows.length
    ? []
    : db.rideRosterEntry.findMany({
        where: {
          passengerId: { in: passengerIds },
          ...ACTIVE_SEAT,
          ride: occupying(windows, exceptRideIds),
        },
        select: { passengerId: true, rideId: true },
      });

export const findBusyCrewOfChapter = async (
  chapterId: string,
  windows: Window[],
  exceptRideIds: string[],
) => {
  if (!windows.length) return { userIds: [], passengerIds: [] };
  const ride = occupying(windows, exceptRideIds);
  const [assignments, seats] = await Promise.all([
    prisma.rideAssignment.findMany({
      where: {
        ride,
        user: { members: { some: { organizationId: chapterId } } },
      },
      distinct: ["userId"],
      select: { userId: true },
    }),
    prisma.rideRosterEntry.findMany({
      where: { ride, ...ACTIVE_SEAT, passenger: { chapterId } },
      distinct: ["passengerId"],
      select: { passengerId: true },
    }),
  ]);
  return {
    userIds: assignments.map(({ userId }) => userId),
    passengerIds: seats.flatMap(({ passengerId }) =>
      passengerId ? [passengerId] : [],
    ),
  };
};

export const findPilotWindowsBetween = async (
  userId: string,
  from: Date,
  to: Date,
) =>
  (
    await prisma.rideAssignment.findMany({
      where: { userId, ride: occupying([{ startsAt: from, endsAt: to }], []) },
      select: { ride: { select: { startsAt: true, endsAt: true } } },
    })
  ).map(({ ride }) => ride);

/**
 * Serialises every write on these rides. Locked in id order, so two writes on
 * both legs of a round trip queue up instead of deadlocking.
 */
export const lockRides = async (
  tx: Prisma.TransactionClient,
  ids: string[],
) => {
  if (!ids.length) return;
  await tx.$queryRaw(
    Prisma.sql`SELECT \`id\` FROM \`ride\` WHERE \`id\` IN (${Prisma.join(
      [...new Set(ids)].sort(),
    )}) ORDER BY \`id\` FOR UPDATE`,
  );
};

export const findRideLegIds = (
  id: string,
  db: Prisma.TransactionClient = prisma,
) =>
  db.ride.findUnique({
    where: { id },
    select: {
      id: true,
      returnLegOfId: true,
      returnLeg: { select: { id: true } },
    },
  });

/** Names for the ids a ride's history refers to, read when the history is shown. */
export const findLogNames = async (
  userIds: string[],
  passengerIds: string[],
) => {
  const [users, riders] = await Promise.all([
    userIds.length
      ? prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true },
        })
      : [],
    passengerIds.length
      ? prisma.passenger.findMany({
          where: { id: { in: passengerIds } },
          select: { id: true, firstName: true, lastName: true },
        })
      : [],
  ]);
  return new Map<string, string>([
    ...users.map((user) => [user.id, user.name] as const),
    ...riders.map((rider) => [rider.id, fullName(rider)] as const),
  ]);
};

const reservationCreate = (trishawIds: string[]) => ({
  create: trishawIds.map((trishawId) => ({ trishawId })),
});

export const insertRide = (
  data: Prisma.RideUncheckedCreateInput,
  trishawIds: string[],
  db: Prisma.TransactionClient = prisma,
) =>
  db.ride.create({
    data: { ...data, trishaws: reservationCreate(trishawIds) },
    select: calendarSelect,
  });

export const updateRide = (
  id: string,
  data: Prisma.RideUncheckedUpdateInput,
  db: Prisma.TransactionClient = prisma,
) => db.ride.update({ where: { id }, data, select: calendarSelect });

/** Rescheduling replaces the reservation set outright, never merges into it. */
export const replaceRideTrishaws = (
  id: string,
  trishawIds: string[],
  db: Prisma.TransactionClient = prisma,
) =>
  db.ride.update({
    where: { id },
    data: { trishaws: { deleteMany: {}, ...reservationCreate(trishawIds) } },
    select: calendarSelect,
  });

export const deleteRideById = (
  id: string,
  db: Prisma.TransactionClient = prisma,
) => db.ride.delete({ where: { id }, select: { id: true } });

export const insertAssignment = (
  data: {
    rideId: string;
    userId: string;
    role: $Enums.RideRole;
    assignedByUserId: string | null;
  },
  db: Prisma.TransactionClient = prisma,
) => db.rideAssignment.create({ data, select: { id: true } });

export const deleteAssignment = (
  rideId: string,
  userId: string,
  role: $Enums.RideRole,
  db: Prisma.TransactionClient = prisma,
) => db.rideAssignment.deleteMany({ where: { rideId, userId, role } });

export const deletePilotSeats = (
  rideIds: string[],
  userId: string,
  db: Prisma.TransactionClient = prisma,
) =>
  db.rideAssignment.deleteMany({
    where: { rideId: { in: rideIds }, userId, role: "pilot" },
  });

/** Appended to the end of the roster — coordinators order riders as they ride. */
export const insertRosterEntry = (
  data: {
    rideId: string;
    passengerId: string;
    position: number;
    bookedByUserId: string | null;
    answerRequested: boolean;
  },
  db: Prisma.TransactionClient = prisma,
) => db.rideRosterEntry.create({ data, select: { id: true } });

export async function insertRosterEntryAt(
  data: {
    rideId: string;
    passengerId: string;
    position: number;
    bookedByUserId: string | null;
    answerRequested: boolean;
  },
  db: Prisma.TransactionClient = prisma,
) {
  await db.rideRosterEntry.updateMany({
    where: { rideId: data.rideId, position: { gte: data.position } },
    data: { position: { increment: 1 } },
  });
  return db.rideRosterEntry.create({ data, select: { id: true } });
}

export async function updateRosterPositions(
  rideId: string,
  passengerIds: string[],
  db: Prisma.TransactionClient = prisma,
) {
  for (const [position, passengerId] of passengerIds.entries())
    await db.rideRosterEntry.updateMany({
      where: { rideId, passengerId },
      data: { position },
    });
}

export const insertRosterEntries = (
  rideId: string,
  passengerIds: string[],
  bookedByUserId: string | null,
  askedIds: ReadonlySet<string>,
  db: Prisma.TransactionClient = prisma,
) =>
  db.rideRosterEntry.createMany({
    data: passengerIds.map((passengerId, position) => ({
      rideId,
      passengerId,
      position,
      bookedByUserId,
      answerRequested: askedIds.has(passengerId),
    })),
  });

const otherLegOfBooking = {
  status: true,
  startsAt: true,
  roster: {
    where: { passengerId: { not: null } },
    select: { passengerId: true, attendance: true, answer: true },
  },
} satisfies Prisma.RideSelect;

/** What an Accept or Decline link needs to know: the seat, and nothing about anyone else. */
export const findBooking = (entryId: string) =>
  prisma.rideRosterEntry.findUnique({
    where: { id: entryId },
    select: {
      id: true,
      attendance: true,
      ...answerColumns,
      passengerId: true,
      ride: {
        select: {
          id: true,
          model: true,
          status: true,
          startsAt: true,
          endsAt: true,
          completedAt: true,
          capacity: true,
          requiredPilots: true,
          locationName: true,
          locationAddress: true,
          chapter: { select: { name: true, timeZone: true } },
          returnLeg: { select: otherLegOfBooking },
          returnLegOf: { select: otherLegOfBooking },
          _count: { select: { roster: activeRoster } },
        },
      },
    },
  });

export const findUnansweredBooking = (rideId: string, passengerId: string) =>
  prisma.rideRosterEntry.findFirst({
    where: {
      rideId,
      passengerId,
      attendance: "booked",
      answerRequested: true,
      answer: null,
    },
    select: { id: true },
  });

export const findDeclinedBookings = (
  rideId: string,
  passengerIds: string[],
  now: Date,
) =>
  prisma.rideRosterEntry.findMany({
    where: {
      rideId,
      passengerId: { in: passengerIds },
      attendance: "cancelled",
      answerRequested: true,
      answer: "declined",
      ride: { status: "scheduled", completedAt: null, startsAt: { gt: now } },
    },
    orderBy: { position: "asc" },
    select: {
      id: true,
      answer: true,
      passenger: { select: { id: true, firstName: true } },
      ride: { select: calendarSelect },
    },
  });

export const clearAcceptances = (
  rideIds: string[],
  db: Prisma.TransactionClient = prisma,
) =>
  db.rideRosterEntry.updateMany({
    where: { rideId: { in: rideIds }, answer: "accepted" },
    data: { answer: null, answeredAt: null, answeredByUserId: null },
  });

export const insertAssignments = (
  rideId: string,
  userIds: string[],
  assignedByUserId: string | null,
  db: Prisma.TransactionClient = prisma,
) =>
  db.rideAssignment.createMany({
    data: userIds.map((userId) => ({
      rideId,
      userId,
      role: "pilot" as const,
      assignedByUserId,
    })),
  });

export const replaceRidePhotos = (
  rideId: string,
  fileIds: string[],
  db: Prisma.TransactionClient = prisma,
) =>
  db.ride.update({
    where: { id: rideId },
    data: {
      photos: {
        deleteMany: {},
        create: fileIds.map((fileId, position) => ({ fileId, position })),
      },
    },
    select: { id: true },
  });

export const deleteRosterEntry = (
  rideId: string,
  passengerId: string,
  db: Prisma.TransactionClient = prisma,
) => db.rideRosterEntry.deleteMany({ where: { rideId, passengerId } });

/**
 * Everything the admin detail page shows. Rider names are here because only a
 * chapter admin reads this shape; the member surfaces have their own selects.
 */
const detailSelect = {
  ...calendarSelect,
  description: true,
  latitude: true,
  longitude: true,
  destinationLatitude: true,
  destinationLongitude: true,
  note: true,
  seriesId: true,
  announced: true,
  announcedAt: true,
  staffingCheckedAt: true,
  riderReminderSentAt: true,
  volunteerReminderSentAt: true,
  demandCheckedAt: true,
  cancellationReasonCode: true,
  cancellationNote: true,
  trishaws: {
    orderBy: { trishaw: { name: "asc" } },
    select: {
      trishaw: {
        select: {
          id: true,
          name: true,
          status: true,
          photoFileId: true,
          type: {
            select: {
              id: true,
              name: true,
              wheelchairAccessible: true,
              photoFileId: true,
            },
          },
        },
      },
    },
  },
  cancelledBy: { select: { id: true, name: true } },
  completedAt: true,
  createdAt: true,
  returnLegOf: {
    select: { id: true, startsAt: true, endsAt: true, status: true },
  },
  returnLeg: {
    select: { id: true, startsAt: true, endsAt: true, status: true },
  },
  assignments: {
    orderBy: { createdAt: "asc" },
    select: {
      role: true,
      attendance: true,
      createdAt: true,
      assignedByUserId: true,
      user: { select: { id: true, name: true, email: true, image: true } },
    },
  },
  roster: {
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      position: true,
      createdAt: true,
      guestName: true,
      attendance: true,
      cancelledAt: true,
      ...answerColumns,
      passenger: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          chapterId: true,
          managedByUserId: true,
          userId: true,
          needsWheelchairBike: true,
          note: true,
          ...pickupColumns,
          user: { select: { email: true, ...pickupColumns } },
        },
      },
    },
  },
} satisfies Prisma.RideSelect;

export type RideDetailRow = Prisma.RideGetPayload<{
  select: typeof detailSelect;
}>;

const listCursorWhere = (cursor: { startsAt: Date; id: string } | null) =>
  cursor
    ? {
        OR: [
          { startsAt: { gt: cursor.startsAt } },
          { startsAt: cursor.startsAt, id: { gt: cursor.id } },
        ],
      }
    : {};

export const findPastRidesForList = (
  chapterIds: string[],
  now: Date,
  take: number,
) =>
  prisma.ride.findMany({
    where: { chapterId: { in: chapterIds }, endsAt: { lte: now } },
    orderBy: [{ startsAt: "desc" }, { id: "desc" }],
    select: calendarSelect,
    take,
  });

export const findUpcomingRidesForList = (
  chapterIds: string[],
  now: Date,
  cursor: { startsAt: Date; id: string } | null,
  take: number,
) =>
  prisma.ride.findMany({
    where: {
      chapterId: { in: chapterIds },
      endsAt: { gt: now },
      ...listCursorWhere(cursor),
    },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    select: calendarSelect,
    take,
  });

export const findRideDetail = (
  id: string,
  db: Prisma.TransactionClient = prisma,
) => db.ride.findUnique({ where: { id }, select: detailSelect });

const trishawRideSelect = {
  id: true,
  chapterId: true,
  model: true,
  status: true,
  startsAt: true,
  endsAt: true,
  locationName: true,
  chapter: { select: { id: true, name: true, timeZone: true } },
  assignments: {
    select: { role: true, user: { select: { id: true, name: true } } },
  },
} satisfies Prisma.RideSelect;

export type TrishawRideRow = Prisma.RideGetPayload<{
  select: typeof trishawRideSelect;
}>;

export const findRidesOfTrishaw = (trishawId: string, take: number) =>
  prisma.ride.findMany({
    where: { trishaws: { some: { trishawId } } },
    orderBy: [{ startsAt: "desc" }, { id: "desc" }],
    select: trishawRideSelect,
    take,
  });

export const findRideIdsWithTrishawFrom = async (
  trishawId: string,
  now: Date,
) =>
  (
    await prisma.ride.findMany({
      where: { trishaws: { some: { trishawId } }, ...upcomingFrom(now) },
      select: { id: true },
    })
  ).map((ride) => ride.id);

export const findUpcomingBookingsOf = (passengerIds: string[], now: Date) =>
  prisma.rideRosterEntry.findMany({
    where: {
      passengerId: { in: passengerIds },
      ...ACTIVE_SEAT,
      ride: upcomingFrom(now),
    },
    select: { rideId: true, passengerId: true },
  });

export const countBookingsBetween = (
  passengerIds: string[],
  window: { startsAt: Date; endsAt: Date },
  exceptRideIds: string[] = [],
) =>
  prisma.rideRosterEntry.count({
    where: {
      passengerId: { in: passengerIds },
      ...ACTIVE_SEAT,
      ride: {
        ...(exceptRideIds.length ? { id: { notIn: exceptRideIds } } : {}),
        status: { not: "cancelled" },
        startsAt: { lt: window.endsAt },
        endsAt: { gt: window.startsAt },
      },
    },
  });

export const countFutureRidesWithTrishaws = (
  chapterId: string,
  trishawIds: string[],
  now: Date,
) =>
  prisma.ride.count({
    where: {
      chapterId,
      ...upcomingFrom(now),
      trishaws: { some: { trishawId: { in: trishawIds } } },
    },
  });

export const WRAP_UP_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * The page after the ride shows the storage access code, so it stays readable
 * only until a day after the ride ends.
 */
const wrapUpOpenAt = (now: Date) =>
  ({
    endsAt: { gte: new Date(now.getTime() - WRAP_UP_WINDOW_MS) },
  }) satisfies Prisma.RideWhereInput;

export const findWrapUpRideForPilot = (
  rideId: string,
  userId: string,
  now: Date,
) =>
  prisma.ride.findFirst({
    where: { id: rideId, ...runningPilotWhere(userId), ...wrapUpOpenAt(now) },
    select: calendarSelect,
  });

export const countPastRidesOfPilot = (userId: string, now: Date) =>
  prisma.ride.count({
    where: {
      assignments: { some: { userId } },
      status: { not: "cancelled" },
      endsAt: { lte: now },
    },
  });

const volunteerRideWhere = (userId: string, chapterIds: string[]) =>
  ({
    assignments: { some: { userId } },
    chapterId: { in: chapterIds },
    status: { not: "cancelled" },
  }) satisfies Prisma.RideWhereInput;

export const countRidesOfVolunteer = (
  userId: string,
  chapterIds: string[],
  window: { endedBy?: Date; startsAfter?: Date },
) =>
  prisma.ride.count({
    where: {
      ...volunteerRideWhere(userId, chapterIds),
      ...(window.endedBy ? { endsAt: { lte: window.endedBy } } : {}),
      ...(window.startsAfter ? { startsAt: { gt: window.startsAfter } } : {}),
    },
  });

export const findLastRideOfVolunteer = (
  userId: string,
  chapterIds: string[],
  now: Date,
) =>
  prisma.ride.findFirst({
    where: { ...volunteerRideWhere(userId, chapterIds), endsAt: { lte: now } },
    orderBy: [{ startsAt: "desc" }, { id: "desc" }],
    select: { startsAt: true },
  });

export const findLatestRideForPilot = (userId: string, now: Date) =>
  prisma.ride.findFirst({
    where: {
      ...runningPilotWhere(userId),
      ...wrapUpOpenAt(now),
      status: { not: "cancelled" },
      startsAt: { lte: now },
    },
    orderBy: [{ startsAt: "desc" }, { id: "desc" }],
    select: pilotSelect,
  });

/**
 * What a pilot may know about a ride before signing up for it: when, where,
 * what kind and how many ride along. Nobody's name, nobody's number — the
 * pilots' ids are only read to count who still pilots, and never leave the
 * facade.
 */
const openSelect = {
  id: true,
  chapterId: true,
  model: true,
  status: true,
  startsAt: true,
  endsAt: true,
  title: true,
  locationName: true,
  locationAddress: true,
  destinationName: true,
  requiredPilots: true,
  chapter: { select: { id: true, name: true, timeZone: true } },
  _count: { select: { roster: activeRoster } },
  assignments: { where: { role: "pilot" }, select: { userId: true } },
  returnLeg: otherLeg,
  returnLegOf: otherLeg,
} satisfies Prisma.RideSelect;

export type OpenRideQueryRow = Prisma.RideGetPayload<{
  select: typeof openSelect;
}>;

const openDetailSelect = {
  ...openSelect,
  description: true,
  ...legPlaces,
  returnLeg: otherLegWithPlaces,
  returnLegOf: otherLegWithPlaces,
  photos: calendarSelect.photos,
} satisfies Prisma.RideSelect;

const stillAhead = (chapterIds: string[], now: Date) =>
  ({
    chapterId: { in: chapterIds },
    status: "scheduled",
    startsAt: { gt: now },
  }) satisfies Prisma.RideWhereInput;

export type RideCursor = { startsAt: Date; id: string };

export const findOpenRidesFor = (
  userId: string,
  chapterIds: string[],
  now: Date,
  until: Date,
  take: number,
  after?: RideCursor,
) =>
  prisma.ride.findMany({
    where: {
      ...stillAhead(chapterIds, now),
      startsAt: { gt: now, lt: until },
      assignments: { none: { userId } },
      ...(after
        ? {
            OR: [
              { startsAt: { gt: after.startsAt } },
              { startsAt: after.startsAt, id: { gt: after.id } },
            ],
          }
        : {}),
    },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    select: openSelect,
    take,
  });

export const findOpenRide = (rideId: string, chapterIds: string[], now: Date) =>
  prisma.ride.findFirst({
    where: { id: rideId, ...stillAhead(chapterIds, now) },
    select: openDetailSelect,
  });

/**
 * The way back of a round trip is checked with its way there, as long as that
 * one is still ahead and unchecked: one outing, one warning.
 */
const uncheckedWithin = (now: Date, until: Date) =>
  ({
    status: "scheduled",
    startsAt: { gt: now, lte: until },
    staffingCheckedAt: null,
    NOT: {
      returnLegOf: {
        is: {
          status: "scheduled",
          startsAt: { gt: now },
          staffingCheckedAt: null,
        },
      },
    },
  }) satisfies Prisma.RideWhereInput;

export const findChaptersWithUncheckedRides = async (now: Date, until: Date) =>
  (
    await prisma.ride.findMany({
      where: uncheckedWithin(now, until),
      distinct: ["chapterId"],
      select: { chapterId: true },
    })
  ).map((ride) => ride.chapterId);

export const findStaffingCandidates = (
  chapterIds: string[],
  now: Date,
  until: Date,
  take: number,
) =>
  prisma.ride.findMany({
    where: { chapterId: { in: chapterIds }, ...uncheckedWithin(now, until) },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    select: { id: true },
    take,
  });

const upcomingPilotSeat = (
  userId: string,
  chapterId: string | null,
  now: Date,
) =>
  ({
    ...(chapterId ? { chapterId } : {}),
    status: "scheduled",
    startsAt: { gt: now },
    assignments: { some: { userId, role: "pilot" } },
  }) satisfies Prisma.RideWhereInput;

/** The rides ahead the person pilots, in one chapter or, with `null`, in all. */
export const findUpcomingPilotSeats = (
  userId: string,
  chapterId: string | null,
  now: Date,
  db: Prisma.TransactionClient = prisma,
) =>
  db.ride.findMany({
    where: upcomingPilotSeat(userId, chapterId, now),
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      startsAt: true,
      title: true,
      locationName: true,
      returnLegOfId: true,
    },
  });

export const clearStaffingChecks = (
  rideIds: string[],
  db: Prisma.TransactionClient = prisma,
) =>
  db.ride.updateMany({
    where: { id: { in: rideIds }, staffingCheckedAt: { not: null } },
    data: { staffingCheckedAt: null },
  });

export const findVacatedSeat = (rideId: string, userId: string) =>
  prisma.ride.findFirst({
    where: {
      id: rideId,
      assignments: { some: { userId, role: "pilot" } },
      chapter: { members: { none: stillPiloting(userId) } },
    },
    select: { id: true },
  });

/** The once-per-ride stamps of the sweep, each beside what it records. */
export type RideMarker =
  "riderReminderSentAt" | "volunteerReminderSentAt" | "demandCheckedAt";

/** A reminder goes only where someone is there to read it. */
const DUE_ONLY_WITH: Record<RideMarker, Prisma.RideWhereInput> = {
  riderReminderSentAt: {
    roster: { some: { ...ACTIVE_SEAT, passengerId: { not: null } } },
  },
  volunteerReminderSentAt: { assignments: { some: {} } },
  demandCheckedAt: {},
};

/**
 * Like the staffing check, the way back of a round trip goes with its way
 * there while that one is still ahead, unstamped and due itself: one outing,
 * one message. A way there nobody is left to remind never holds its way back.
 */
const dueWithin = (marker: RideMarker, now: Date, until: Date) =>
  ({
    status: "scheduled",
    startsAt: { gt: now, lte: until },
    [marker]: null,
    ...DUE_ONLY_WITH[marker],
    NOT: {
      returnLegOf: {
        is: {
          status: "scheduled",
          startsAt: { gt: now },
          [marker]: null,
          ...DUE_ONLY_WITH[marker],
        },
      },
    },
  }) as Prisma.RideWhereInput;

export const findChaptersWithRidesDue = async (
  marker: RideMarker,
  now: Date,
  until: Date,
) =>
  (
    await prisma.ride.findMany({
      where: dueWithin(marker, now, until),
      distinct: ["chapterId"],
      select: { chapterId: true },
    })
  ).map((ride) => ride.chapterId);

export const findRidesWithOpenChat = (endedBy: Date, take: number) =>
  prisma.ride.findMany({
    where: {
      status: { not: "cancelled" },
      endsAt: { lte: endedBy },
      chatFrozenAt: null,
    },
    orderBy: [{ endsAt: "asc" }, { id: "asc" }],
    select: { id: true },
    take,
  });

export const stampChatFrozen = async (rideId: string, now: Date) =>
  (
    await prisma.ride.updateMany({
      where: { id: rideId, chatFrozenAt: null },
      data: { chatFrozenAt: now },
    })
  ).count > 0;

export const findRidesDue = (
  marker: RideMarker,
  chapterIds: string[],
  now: Date,
  until: Date,
  take: number,
) =>
  prisma.ride.findMany({
    where: { chapterId: { in: chapterIds }, ...dueWithin(marker, now, until) },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    select: { id: true },
    take,
  });

export const updateRosterEntry = (
  id: string,
  data: Prisma.RideRosterEntryUncheckedUpdateInput,
  db: Prisma.TransactionClient = prisma,
) => db.rideRosterEntry.update({ where: { id }, data, select: { id: true } });

export const insertWalkUp = (
  data: {
    rideId: string;
    guestName: string;
    position: number;
    bookedByUserId: string | null;
  },
  db: Prisma.TransactionClient = prisma,
) =>
  db.rideRosterEntry.create({
    data: { ...data, attendance: "booked" },
    select: { id: true },
  });

export const deleteRosterEntryById = (
  id: string,
  db: Prisma.TransactionClient = prisma,
) => db.rideRosterEntry.delete({ where: { id }, select: { id: true } });

export const updateAssignmentAttendance = (
  where: { rideId: string; userId?: string },
  from: $Enums.AssignmentAttendance[],
  attendance: $Enums.AssignmentAttendance,
  db: Prisma.TransactionClient = prisma,
) =>
  db.rideAssignment.updateMany({
    where: { ...where, role: "pilot", attendance: { in: from } },
    data: { attendance },
  });

const debriefSelect = {
  id: true,
  userId: true,
  distanceKm: true,
  note: true,
  createdAt: true,
  updatedAt: true,
  user: { select: { id: true, name: true } },
} satisfies Prisma.RideDebriefSelect;

export type RideDebriefRow = Prisma.RideDebriefGetPayload<{
  select: typeof debriefSelect;
}>;

export const upsertDebrief = (
  rideId: string,
  userId: string,
  data: Omit<Prisma.RideDebriefUncheckedCreateInput, "rideId" | "userId">,
  db: Prisma.TransactionClient = prisma,
) =>
  db.rideDebrief.upsert({
    where: { rideId_userId: { rideId, userId } },
    create: { rideId, userId, ...data },
    update: data,
    select: debriefSelect,
  });

export const findDebriefsOfRide = (rideId: string) =>
  prisma.rideDebrief.findMany({
    where: { rideId },
    orderBy: { createdAt: "asc" },
    select: debriefSelect,
  });

export const findDebrief = (
  rideId: string,
  userId: string,
  db: Prisma.TransactionClient = prisma,
) =>
  db.rideDebrief.findUnique({
    where: { rideId_userId: { rideId, userId } },
    select: debriefSelect,
  });

/** Names for the roster entries a ride's history refers to: a rider's, or a walk-up's own. */
export const findEntryNames = async (entryIds: string[]) =>
  entryIds.length
    ? new Map(
        (
          await prisma.rideRosterEntry.findMany({
            where: { id: { in: entryIds } },
            select: {
              id: true,
              guestName: true,
              passenger: { select: { firstName: true, lastName: true } },
            },
          })
        ).map((entry) => [
          entry.id,
          entry.passenger ? fullName(entry.passenger) : entry.guestName,
        ]),
      )
    : new Map<string, string | null>();

/**
 * An announced event as the chapter's riders see it before they book: the
 * story, the place and how many seats are taken. Never who took them.
 */
const announcedSelect = {
  id: true,
  chapterId: true,
  model: true,
  status: true,
  startsAt: true,
  endsAt: true,
  title: true,
  description: true,
  capacity: true,
  locationName: true,
  locationAddress: true,
  latitude: true,
  longitude: true,
  chapter: {
    select: { id: true, name: true, timeZone: true, address: true },
  },
  photos: {
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { fileId: true },
  },
  _count: { select: { roster: activeRoster } },
} satisfies Prisma.RideSelect;

export type AnnouncedEventRow = Prisma.RideGetPayload<{
  select: typeof announcedSelect;
}>;

const announcedIn = (chapterIds: string[], now: Date) =>
  ({
    ...stillAhead(chapterIds, now),
    model: "event",
    announced: true,
  }) satisfies Prisma.RideWhereInput;

export const findAnnouncedEvents = (
  chapterIds: string[],
  now: Date,
  take: number,
) =>
  prisma.ride.findMany({
    where: announcedIn(chapterIds, now),
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    select: announcedSelect,
    take,
  });

export const findPublicEvent = (rideId: string, now: Date) =>
  prisma.ride.findFirst({
    where: {
      id: rideId,
      model: "event",
      announced: true,
      status: "scheduled",
      startsAt: { gt: now },
    },
    select: {
      id: true,
      title: true,
      description: true,
      startsAt: true,
      endsAt: true,
      chapter: { select: { name: true, timeZone: true } },
      photos: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { fileId: true },
      },
    },
  });

export const findBookingsOn = (rideIds: string[], passengerIds: string[]) =>
  prisma.rideRosterEntry.findMany({
    where: {
      rideId: { in: rideIds },
      passengerId: { in: passengerIds },
      ...ACTIVE_SEAT,
    },
    select: { rideId: true, passengerId: true },
  });

export const findAnnouncedEvent = (
  rideId: string,
  chapterIds: string[],
  now: Date,
) =>
  prisma.ride.findFirst({
    where: { id: rideId, ...announcedIn(chapterIds, now) },
    select: announcedSelect,
  });

const publicEventSelect = {
  id: true,
  title: true,
  description: true,
  startsAt: true,
  endsAt: true,
  locationName: true,
  locationAddress: true,
  capacity: true,
  chapter: { select: { id: true, name: true, city: true, timeZone: true } },
  photos: {
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { fileId: true },
  },
  _count: { select: { roster: activeRoster } },
} satisfies Prisma.RideSelect;

export type PublicEventRow = Prisma.RideGetPayload<{
  select: typeof publicEventSelect;
}>;

export type PublicEventTense = "upcoming" | "past";
export type PublicEventWindow = { now: Date; pastSince: Date };

const PUBLIC_EVENT = {
  model: "event",
  announced: true,
} satisfies Prisma.RideWhereInput;

const publicTense = (
  tense: PublicEventTense,
  { now, pastSince }: PublicEventWindow,
): Prisma.RideWhereInput =>
  tense === "upcoming"
    ? { status: "scheduled", endsAt: { gt: now } }
    : {
        status: { in: ["scheduled", "completed"] },
        endsAt: { lte: now, gte: pastSince },
      };

const publicEitherTense = (window: PublicEventWindow) => ({
  OR: [publicTense("upcoming", window), publicTense("past", window)],
});

const literalLike = (text: string) => text.replace(/[\\%_]/g, "\\$&");

const matchingText = (q: string | undefined): Prisma.RideWhereInput => {
  if (!q) return {};
  const contains = literalLike(q);
  return {
    OR: [
      { title: { contains } },
      { description: { contains } },
      { locationName: { contains } },
      { locationAddress: { contains } },
    ],
  };
};

export const findPublicEvents = ({
  chapterIds,
  tense,
  window,
  q,
  between,
  after,
  take,
}: {
  chapterIds: string[];
  tense: PublicEventTense;
  window: PublicEventWindow;
  q?: string;
  between?: { from: Date; to: Date };
  after: RideCursor | null;
  take: number;
}) => {
  const direction = tense === "upcoming" ? "asc" : "desc";
  const beyond = tense === "upcoming" ? "gt" : "lt";
  return prisma.ride.findMany({
    where: {
      ...PUBLIC_EVENT,
      chapterId: { in: chapterIds },
      AND: [
        publicTense(tense, window),
        matchingText(q),
        between ? { startsAt: { gte: between.from, lt: between.to } } : {},
        after
          ? {
              OR: [
                { startsAt: { [beyond]: after.startsAt } },
                { startsAt: after.startsAt, id: { [beyond]: after.id } },
              ],
            }
          : {},
      ],
    },
    orderBy: [{ startsAt: direction }, { id: direction }],
    select: publicEventSelect,
    take,
  });
};

export const findPublicEventsBetween = ({
  chapterIds,
  window,
  q,
  between,
  take,
}: {
  chapterIds: string[];
  window: PublicEventWindow;
  q?: string;
  between: { from: Date; to: Date };
  take: number;
}) =>
  prisma.ride.findMany({
    where: {
      ...PUBLIC_EVENT,
      chapterId: { in: chapterIds },
      startsAt: { gte: between.from, lt: between.to },
      AND: [publicEitherTense(window), matchingText(q)],
    },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    select: publicEventSelect,
    take,
  });

export const findPublicEventInScope = (
  rideId: string,
  chapterIds: string[],
  window: PublicEventWindow,
) =>
  prisma.ride.findFirst({
    where: {
      ...PUBLIC_EVENT,
      id: rideId,
      chapterId: { in: chapterIds },
      ...publicEitherTense(window),
    },
    select: publicEventSelect,
  });
