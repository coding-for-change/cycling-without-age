import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

type Db = Prisma.TransactionClient;

/** Changes nothing, and counts nothing, when the account is already that way. */
export const setSuspended = (
  userId: string,
  { suspended, note }: { suspended: boolean; note: string | null },
  db: Db,
) =>
  db.user.updateMany({
    where: {
      id: userId,
      ...(suspended
        ? { OR: [{ banned: null }, { banned: false }] }
        : { banned: true }),
    },
    data: { banned: suspended, banReason: note, banExpires: null },
  });

export const deleteSessionsOf = (userId: string, db: Db) =>
  db.session.deleteMany({ where: { userId } });

export const findSuspension = (userId: string) =>
  prisma.user.findFirst({
    where: { id: userId, banned: true },
    select: { banReason: true },
  });
