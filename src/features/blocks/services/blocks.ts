import { prisma } from "@/lib/prisma";

export const upsertBlock = (blockerId: string, blockedId: string) =>
  prisma.userBlock.upsert({
    where: { blockerId_blockedId: { blockerId, blockedId } },
    create: { blockerId, blockedId },
    update: {},
  });

export const deleteBlock = (blockerId: string, blockedId: string) =>
  prisma.userBlock.deleteMany({ where: { blockerId, blockedId } });

export const findBlockedBy = (blockerId: string) =>
  prisma.userBlock.findMany({
    where: { blockerId },
    orderBy: { createdAt: "desc" },
    select: { blocked: { select: { id: true, name: true } } },
  });

export const countBlocksBetween = (userId: string, otherUserId: string) =>
  prisma.userBlock.count({
    where: {
      OR: [
        { blockerId: userId, blockedId: otherUserId },
        { blockerId: otherUserId, blockedId: userId },
      ],
    },
  });

export const findBlockersOf = (blockedId: string, among: string[]) =>
  prisma.userBlock.findMany({
    where: { blockedId, blockerId: { in: among } },
    select: { blockerId: true },
  });

export const findBlocksInvolving = (userId: string) =>
  prisma.userBlock.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
