import { prisma } from "@/lib/prisma";

export const findHostView = (embedId: string, day: Date, host: string) =>
  prisma.embedDailyView.findUnique({
    where: { embedId_day_host: { embedId, day, host } },
    select: { host: true },
  });

export const countHostsOn = (embedId: string, day: Date) =>
  prisma.embedDailyView.count({ where: { embedId, day } });

export async function incrementView(embedId: string, day: Date, host: string) {
  await prisma.embedDailyView.createMany({
    data: [{ embedId, day, host, views: 0 }],
    skipDuplicates: true,
  });
  const { count } = await prisma.embedDailyView.updateMany({
    where: { embedId, day, host },
    data: { views: { increment: 1 } },
  });
  return count > 0;
}

export const sumViews = (embedIds: string[], since: Date) =>
  prisma.embedDailyView.groupBy({
    by: ["embedId"],
    where: { embedId: { in: embedIds }, day: { gte: since } },
    _sum: { views: true },
  });

export const findViewsSince = (embedId: string, since: Date) =>
  prisma.embedDailyView.findMany({
    where: { embedId, day: { gte: since } },
    orderBy: [{ day: "asc" }, { host: "asc" }],
    select: { day: true, host: true, views: true },
  });

export const deleteViewsBefore = (embedId: string, day: Date) =>
  prisma.embedDailyView.deleteMany({ where: { embedId, day: { lt: day } } });
