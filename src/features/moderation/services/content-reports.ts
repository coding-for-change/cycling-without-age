import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import type { ReviewReach } from "../reach";
import type { ReportOutcome, ReportStatus } from "../schemas";

type Db = Prisma.TransactionClient;

const summarySelect = {
  id: true,
  kind: true,
  reason: true,
  status: true,
  createdAt: true,
  decidedAt: true,
  chapter: { select: { id: true, name: true, timeZone: true } },
  reporter: { select: { id: true, name: true } },
  reportedUser: { select: { id: true, name: true } },
  reportedPassenger: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.ContentReportSelect;

const detailSelect = {
  ...summarySelect,
  aboutAdmin: true,
  messageId: true,
  messageSentAt: true,
  manager: { select: { id: true, name: true } },
  message: { select: { deletedAt: true } },
  decidedBy: { select: { id: true, name: true } },
  dek: true,
  keyVersion: true,
  messageText: true,
  note: true,
  decisionNote: true,
} satisfies Prisma.ContentReportSelect;

const routingSelect = {
  status: true,
  kind: true,
  reason: true,
  chapterId: true,
  reporterUserId: true,
  reportedUserId: true,
  managerUserId: true,
  reportedPassenger: { select: { managedByUserId: true } },
  aboutAdmin: true,
  messageId: true,
} satisfies Prisma.ContentReportSelect;

export type ReportSummaryRow = Prisma.ContentReportGetPayload<{
  select: typeof summarySelect;
}>;
export type ReportDetailRow = Prisma.ContentReportGetPayload<{
  select: typeof detailSelect;
}>;

/** Nobody reviews a report they made or answer for, whatever their role. */
const notInvolving = (userId: string): Prisma.ContentReportWhereInput[] => [
  { OR: [{ reporterUserId: null }, { reporterUserId: { not: userId } }] },
  { OR: [{ reportedUserId: null }, { reportedUserId: { not: userId } }] },
  { OR: [{ managerUserId: null }, { managerUserId: { not: userId } }] },
  {
    OR: [
      { reportedPassengerId: null },
      { reportedPassenger: { managedByUserId: { not: userId } } },
    ],
  },
];

const reachableBy = (reach: ReviewReach): Prisma.ContentReportWhereInput => ({
  AND: [
    ...notInvolving(reach.reviewerId),
    reach.everywhere
      ? {}
      : {
          OR: [
            { aboutAdmin: false, chapterId: { in: reach.chapterIds } },
            { aboutAdmin: true, chapterId: { in: reach.countryChapterIds } },
          ],
        },
  ],
});

export const insertReport = (
  data: Prisma.ContentReportUncheckedCreateInput,
  db: Db,
) => db.contentReport.create({ data, select: { id: true } });

export const findReport = (id: string, reach: ReviewReach) =>
  prisma.contentReport.findFirst({
    where: { id, ...reachableBy(reach) },
    select: detailSelect,
  });

export type ReportFilter = { open: boolean; chapterIds: string[] | null };

const listedFor = (
  reach: ReviewReach,
  { open, chapterIds }: ReportFilter,
): Prisma.ContentReportWhereInput => ({
  ...reachableBy(reach),
  status: open ? "open" : { not: "open" },
  ...(chapterIds ? { chapterId: { in: chapterIds } } : {}),
});

export const countReports = (reach: ReviewReach, filter: ReportFilter) =>
  prisma.contentReport.count({ where: listedFor(reach, filter) });

export const findReports = (
  reach: ReviewReach,
  { open, chapterIds, take }: ReportFilter & { take: number },
) =>
  prisma.contentReport.findMany({
    where: listedFor(reach, { open, chapterIds }),
    orderBy: open ? { createdAt: "asc" } : { decidedAt: "desc" },
    take,
    select: summarySelect,
  });

export const findReportRouting = (id: string) =>
  prisma.contentReport.findUnique({ where: { id }, select: routingSelect });

export const findReportForDecision = (id: string, db: Db) =>
  db.contentReport.findUnique({
    where: { id },
    select: { ...routingSelect, dek: true, keyVersion: true },
  });

export const findDecisionNote = (id: string) =>
  prisma.contentReport.findUnique({
    where: { id },
    select: { dek: true, keyVersion: true, decisionNote: true },
  });

export const findOpenReportsOfMessage = (messageId: string, db: Db) =>
  db.contentReport.findMany({
    where: { messageId, status: "open" },
    select: { id: true, chapterId: true },
  });

export const closeReport = (
  id: string,
  from: ReportStatus[],
  data: {
    status: ReportOutcome;
    decidedByUserId: string;
    decidedAt: Date;
    decisionNote?: Uint8Array<ArrayBuffer> | null;
  },
  db: Db,
) =>
  db.contentReport.updateMany({
    where: { id, status: { in: from } },
    data: { ...data, openKey: null },
  });

export const deleteReportsDecidedBefore = (before: Date) =>
  prisma.contentReport.deleteMany({
    where: { status: { not: "open" }, decidedAt: { lt: before } },
  });
