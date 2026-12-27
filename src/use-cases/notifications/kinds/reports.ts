import { z } from "zod";
import { chapters } from "@/features/chapters";
import { moderation } from "@/features/moderation";
import { reportReason } from "@/features/moderation/schemas";
import { ORG_NAME } from "@/lib/brand";
import { formatMessage } from "@/lib/i18n/format";
import { logger } from "@/lib/observability/logger";
import {
  chapterAdminIds,
  countryAdminIds,
  excluding,
  nameOfChapter,
  superadminIds,
} from "./lookups";
import { defineKind, type Recipient } from "./types";

const chapterNameOf = (chapterId: string | null) =>
  chapterId === null ? null : nameOfChapter(chapterId);

async function countryAdminIdsOfChapter(chapterId: string) {
  const countryId = await chapters.getChapterCountryId(chapterId);
  return countryId ? countryAdminIds(countryId) : [];
}

/**
 * The admins closest to the report hear about it: the chapter's, else the
 * country's, else the superadmins. A report about someone who runs something
 * starts at the country, and nobody involved in it is ever asked.
 */
async function reviewersOf(reportId: string): Promise<string[]> {
  const report = await moderation.getReportRouting(reportId);
  if (!report || report.status !== "open") return [];
  const { chapterId, aboutAdmin, involvedUserIds } = report;

  const levels = [
    ...(chapterId && !aboutAdmin ? [() => chapterAdminIds(chapterId)] : []),
    ...(chapterId ? [() => countryAdminIdsOfChapter(chapterId)] : []),
    superadminIds,
  ];
  for (const adminIds of levels) {
    const reviewers = excluding(await adminIds(), ...involvedUserIds);
    if (reviewers.length > 0) return reviewers;
  }
  logger.warn(
    { event: "report.no_reviewer", report_id: reportId },
    "nobody is left to review this report",
  );
  return [];
}

export const reportSubmitted = defineKind({
  event: "report.submitted",
  category: "moderation",
  confidential: true,
  policy: { push: true, email: "always", optional: false },
  switches: { push: "notifyReportPush", email: "notifyReportEmail" },
  payload: z.object({
    chapterName: z.string().nullable(),
    kind: z.enum(["message", "person"]),
    reason: reportReason,
  }),
  recipients: (event) => reviewersOf(event.reportId),
  params: async (event) => {
    const [report, chapterName] = await Promise.all([
      moderation.getReportRouting(event.reportId),
      chapterNameOf(event.chapterId),
    ]);
    return {
      chapterName,
      kind: report?.kind ?? "message",
      reason: report?.reason ?? "other",
    };
  },
  href: (event) => `/admin/moderation/${event.reportId}`,
  message: ({ chapterName, kind, reason }, strings, locale) => {
    const copy = strings.reportSubmitted;
    const values = {
      chapter: chapterName ?? ORG_NAME,
      reason: strings.reportReasons[reason],
    };
    return {
      subject: formatMessage(copy.subject, values, locale),
      preview: copy.preview,
      heading: kind === "message" ? copy.headingMessage : copy.headingPerson,
      body: formatMessage(copy.intro, values, locale),
      cta: copy.cta,
      footer: copy.footer,
    };
  },
});

const removedContent = z.enum(["message", "ownProfile", "managedProfile"]);

/**
 * The reporter hears that someone looked, not what was decided. The person
 * whose content went hears why, and never who reported it. The admin's note
 * is read from the report each time, so it disappears with the report.
 */
export const reportDecided = defineKind({
  event: "report.decided",
  category: "moderation",
  confidential: true,
  policy: { push: true, email: "always", optional: false },
  payload: z.object({
    audience: z.enum(["reporter", "reported"]).optional(),
    reportId: z.string(),
    chapterName: z.string().nullable(),
    content: removedContent,
    reason: reportReason,
    note: z.string().nullable().optional(),
  }),
  recipients: async ({ reportId, tellReporter, tellReported }) => {
    const report = await moderation.getReportRouting(reportId);
    const recipients: Recipient[] = [];
    if (tellReported && report?.answerableUserId)
      recipients.push({
        userId: report.answerableUserId,
        audience: "reported",
      });
    if (tellReporter && report?.reporterUserId)
      recipients.push({ userId: report.reporterUserId, audience: "reporter" });
    return recipients;
  },
  params: async (event) => {
    const [report, chapterName] = await Promise.all([
      moderation.getReportRouting(event.reportId),
      chapterNameOf(event.chapterId),
    ]);
    const profile = report?.managerUserId
      ? ("managedProfile" as const)
      : ("ownProfile" as const);
    return {
      reportId: event.reportId,
      chapterName,
      content: report?.kind === "person" ? profile : ("message" as const),
      reason: report?.reason ?? "other",
    };
  },
  hydrate: async (params) =>
    params.audience === "reported"
      ? { ...params, note: await moderation.getDecisionNote(params.reportId) }
      : params,
  href: () => "/legal/terms",
  message: (params, strings, locale) => {
    if (params.audience !== "reported") return strings.reportReviewed;

    const copy = strings.contentRemoved;
    const values = {
      chapter: params.chapterName ?? ORG_NAME,
      reason: strings.reportReasons[params.reason],
    };
    return {
      subject: copy.subject[params.content],
      preview: copy.preview,
      heading: copy.subject[params.content],
      body: `${formatMessage(copy.intro[params.content], values, locale)} ${copy.objection}`,
      note: params.note
        ? { heading: copy.noteHeading, text: params.note }
        : null,
      cta: copy.cta,
      footer: copy.footer,
    };
  },
});
