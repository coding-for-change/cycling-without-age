import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

export const findProfile = (userId: string) =>
  prisma.user.findUnique({
    where: { id: userId },
    select: {
      name: true,
      email: true,
      image: true,
      phoneNumber: true,
      locale: true,
      birthDate: true,
      gender: true,
      residence: true,
      address: true,
      latitude: true,
      longitude: true,
      managesOthers: true,
      notifyEmail: true,
      notifyPush: true,
      notifyChatPush: true,
      notifyChatEmail: true,
      consentSafetyAt: true,
      privacyReadAt: true,
      termsVersion: true,
      passkeyPromptedAt: true,
      onboardedAt: true,
      createdByUserId: true,
      claimedAt: true,
      _count: { select: { passkeys: true, passengers: true } },
    },
  });

export const countPasskeysOf = (userId: string) =>
  prisma.passkey.count({ where: { userId } });

export const updateProfile = (userId: string, data: Prisma.UserUpdateInput) =>
  prisma.user.update({ where: { id: userId }, data });

export const stampOnboarded = (
  userId: string,
  db: Prisma.TransactionClient = prisma,
) =>
  db.user.updateMany({
    where: { id: userId, onboardedAt: null },
    data: { onboardedAt: new Date() },
  });

export const fillHelperRelationship = (
  userId: string,
  helperRelationship: string,
) =>
  prisma.user.updateMany({
    where: { id: userId, helperRelationship: null },
    data: { helperRelationship },
  });

export const findBan = (userId: string) =>
  prisma.user.findUnique({
    where: { id: userId },
    select: { banned: true, banExpires: true },
  });

export const findUserIdByEmail = (email: string) =>
  prisma.user.findUnique({ where: { email }, select: { id: true } });

export const findUserIdByPhone = (phoneNumber: string) =>
  prisma.user.findFirst({ where: { phoneNumber }, select: { id: true } });

export const findProfilesByName = (
  query: string,
  limit: number,
  excludeUserId: string,
) =>
  prisma.user.findMany({
    where: { id: { not: excludeUserId }, name: { contains: query } },
    orderBy: { name: "asc" },
    take: limit,
    select: { id: true, name: true, email: true },
  });

export const findProfiles = (userIds: string[]) =>
  prisma.user.findMany({
    where: { id: { in: userIds } },
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      locale: true,
      notifyChatPush: true,
      notifyChatEmail: true,
    },
  });

export const findAccessAccounts = (userIds: string[]) =>
  prisma.user.findMany({
    where: { id: { in: userIds } },
    select: {
      id: true,
      name: true,
      email: true,
      birthDate: true,
      createdByUserId: true,
      claimedAt: true,
    },
  });
