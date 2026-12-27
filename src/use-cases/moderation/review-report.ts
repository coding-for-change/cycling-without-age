import { chat } from "@/features/chat";
import {
  moderation,
  type ReportDetail,
  type ReviewInput,
  type ReviewReach,
} from "@/features/moderation";
import { personProfiles } from "@/features/person-profiles";
import { DomainError } from "@/lib/domain-error";
import { resolvePerson } from "@/use-cases/person-access";

const reportedSubject = ({ reportedPassenger, reportedUser }: ReportDetail) => {
  if (reportedPassenger)
    return { kind: "passenger" as const, id: reportedPassenger.id };
  if (reportedUser) return { kind: "user" as const, id: reportedUser.id };
  return null;
};

async function removeReportedContent(report: ReportDetail) {
  if (report.kind === "message") {
    if (!report.messageId) throw new DomainError("contentGone");
    await chat.removeMessageAsModerator(report.messageId);
    return;
  }

  const subject = reportedSubject(report);
  const person = subject ? await resolvePerson(subject) : null;
  if (!person) throw new DomainError("contentGone");
  await personProfiles.clearSharedContent(person.subject);
}

/**
 * The content goes first and the report closes after, so nobody is told about
 * a removal that did not happen.
 */
export async function reviewReport(
  reach: ReviewReach,
  { reportId, outcome, note }: ReviewInput,
) {
  const report = await moderation.getReport(reportId, reach);
  if (!report) throw new DomainError("unknownReport");
  if (report.status !== "open") throw new DomainError("alreadyDecided");

  if (outcome === "removed") await removeReportedContent(report);
  await moderation.decide(reportId, {
    outcome,
    note,
    actorUserId: reach.reviewerId,
  });
}
