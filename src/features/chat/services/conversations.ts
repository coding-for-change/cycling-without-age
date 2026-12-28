import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import type {
  ConversationKind,
  ConversationMemberRole,
  ConversationOrigin,
} from "../schemas";

const withCounts = {
  _count: { select: { members: true } },
  members: { take: 2, select: { userId: true } },
} as const;

export const findConversationById = (
  id: string,
  db: Prisma.TransactionClient = prisma,
) => db.conversation.findUnique({ where: { id } });

export const findConversationWithCounts = (
  id: string,
  db: Prisma.TransactionClient = prisma,
) => db.conversation.findUnique({ where: { id }, include: withCounts });

export const findConversationByRideId = (
  rideId: string,
  db: Prisma.TransactionClient = prisma,
) =>
  db.conversation.findUnique({
    where: { rideId },
    select: { id: true, frozenAt: true },
  });

export const findRideIdsOfMemberChats = async (
  userId: string,
  chapterId: string,
) =>
  (
    await prisma.conversation.findMany({
      where: {
        origin: "ride",
        chapterId,
        rideId: { not: null },
        members: { some: { userId } },
      },
      select: { rideId: true },
    })
  ).flatMap(({ rideId }) => (rideId ? [rideId] : []));

export const findConversationByDirectKey = (
  directKey: string,
  db: Prisma.TransactionClient = prisma,
) => db.conversation.findUnique({ where: { directKey } });

export const findSharedConversation = (userId: string, otherUserId: string) =>
  prisma.conversation.findFirst({
    where: {
      AND: [
        { members: { some: { userId } } },
        { members: { some: { userId: otherUserId } } },
      ],
    },
    select: { id: true },
  });

/** Three members are enough to tell a chat of two from a bigger one. */
export const findFirstMembers = (conversationId: string) =>
  prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { origin: true, members: { select: { userId: true }, take: 3 } },
  });

export const findConversationsInScope = (
  {
    chapterIds,
    take,
    before,
  }: { chapterIds: string[] | null; take: number; before?: Date },
  db: Prisma.TransactionClient = prisma,
) =>
  db.conversation.findMany({
    where: {
      ...(chapterIds ? { chapterId: { in: chapterIds } } : {}),
      ...(before ? { lastMessageAt: { lt: before } } : {}),
    },
    orderBy: { lastMessageAt: "desc" },
    take,
    include: withCounts,
  });

export const insertConversation = (
  {
    members,
    dek,
    ...conversation
  }: {
    kind: ConversationKind;
    origin?: ConversationOrigin;
    title?: string | null;
    chapterId: string | null;
    createdByUserId: string | null;
    directKey?: string | null;
    rideId?: string | null;
    dek: Uint8Array;
    keyVersion: number;
    announcementOnly?: boolean;
    followsRole?: string | null;
    members: {
      userId: string;
      role: ConversationMemberRole;
      viaRole?: boolean;
    }[];
  },
  db: Prisma.TransactionClient = prisma,
) =>
  db.conversation.create({
    data: {
      ...conversation,
      dek: Buffer.from(dek),
      members: { create: members },
    },
    include: withCounts,
  });

export const stampTitle = (
  id: string,
  title: string,
  db: Prisma.TransactionClient = prisma,
) =>
  db.conversation.update({
    where: { id },
    data: { title },
    select: { id: true },
  });

export const stampFollowsRole = (
  id: string,
  followsRole: string | null,
  db: Prisma.TransactionClient = prisma,
) =>
  db.conversation.update({
    where: { id },
    data: { followsRole },
    select: { id: true },
  });

export const findRoleGroupsOfChapter = (
  chapterId: string,
  db: Prisma.TransactionClient = prisma,
) =>
  db.conversation.findMany({
    where: { chapterId, kind: "group", followsRole: { not: null } },
    select: { id: true, followsRole: true },
  });

export const lockConversation = async (
  id: string,
  db: Prisma.TransactionClient,
) => {
  await db.$queryRaw`SELECT id FROM conversation WHERE id = ${id} FOR UPDATE`;
};

export const stampLastMessage = (
  id: string,
  data: { lastSeq: number; lastMessageId: string; lastMessageAt: Date },
  db: Prisma.TransactionClient = prisma,
) => db.conversation.update({ where: { id }, data, select: { id: true } });

export const stampAnnouncementOnly = (
  id: string,
  announcementOnly: boolean,
  db: Prisma.TransactionClient = prisma,
) =>
  db.conversation.update({
    where: { id },
    data: { announcementOnly },
    select: { id: true },
  });

export const stampFrozenAt = (
  id: string,
  frozenAt: Date | null,
  db: Prisma.TransactionClient = prisma,
) =>
  db.conversation.update({
    where: { id },
    data: { frozenAt },
    select: { id: true },
  });

export const deleteConversationById = (
  id: string,
  db: Prisma.TransactionClient = prisma,
) => db.conversation.deleteMany({ where: { id } });

export const deleteEmptyConversations = (
  db: Prisma.TransactionClient = prisma,
) => db.conversation.deleteMany({ where: { members: { none: {} } } });
