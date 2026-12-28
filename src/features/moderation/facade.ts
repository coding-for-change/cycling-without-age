import {
  decryptText,
  encryptText,
  generateDek,
  unwrapDek,
  wrapDek,
} from "@/lib/crypto/chat-cipher";
import { DomainError, mapping } from "@/lib/domain-error";
import { transaction } from "@/lib/events";
import type { ReviewReach } from "./reach";
import type { ReportKind, ReportOutcome, ReportReason } from "./schemas";
import {
  closeReport,
  countReports,
  deleteReportsDecidedBefore,
  findDecisionNote,
  findOpenReportsOfMessage,
  findReport,
  findReportForDecision,
  findReportRouting,
  findReports,
  insertReport,
  type ReportDetailRow,
  type ReportFilter,
  type ReportSummaryRow,
} from "./services/content-reports";

const DAY_MS = 24 * 60 * 60 * 1000;
const LIST_MAX = 200;

/** Promised in the privacy notice: `src/messages/legal/privacy.*.md`. */
export const DECIDED_REPORT_RETENTION_DAYS = 60;

type SecretField = "messageText" | "note" | "decisionNote";
type ReportKey = { dek: Uint8Array; keyVersion: number };

const seal = (key: Buffer, field: SecretField, text: string | null) =>
  text === null ? null : Buffer.from(encryptText(key, text, field));

const unseal = (key: Buffer, field: SecretField, sealed: Uint8Array | null) =>
  sealed === null ? null : decryptText(key, Buffer.from(sealed), field);

const keyOf = ({ dek, keyVersion }: ReportKey) =>
  unwrapDek(Buffer.from(dek), keyVersion);

export type ReportSummary = ReportSummaryRow;

export type ReportDetail = ReturnType<typeof toDetail>;

function toDetail(row: ReportDetailRow) {
  const { dek, keyVersion, message, ...report } = row;
  const key = keyOf({ dek, keyVersion });
  return {
    ...report,
    messageGone: message === null || message.deletedAt !== null,
    messageText: unseal(key, "messageText", report.messageText),
    note: unseal(key, "note", report.note),
    decisionNote: unseal(key, "decisionNote", report.decisionNote),
  };
}

export type NewReport = {
  kind: ReportKind;
  reason: ReportReason;
  note: string | null;
  reporterUserId: string;
  reportedUserId: string | null;
  reportedPassengerId: string | null;
  managerUserId: string | null;
  aboutAdmin: boolean;
  chapterId: string | null;
  message: { id: string; text: string; sentAt: Date } | null;
};

const openKeyOf = (report: NewReport) => {
  const target =
    report.message?.id ?? report.reportedPassengerId ?? report.reportedUserId;
  return `${report.reporterUserId}:${report.kind}:${target}`;
};

export async function submit({ message, note, ...report }: NewReport) {
  const key = generateDek();
  const { wrapped, keyVersion } = wrapDek(key);

  return mapping(
    () =>
      transaction(async (tx, emit) => {
        const { id } = await insertReport(
          {
            ...report,
            openKey: openKeyOf({ message, note, ...report }),
            messageId: message?.id ?? null,
            messageSentAt: message?.sentAt ?? null,
            dek: Buffer.from(wrapped),
            keyVersion,
            messageText: seal(key, "messageText", message?.text ?? null),
            note: seal(key, "note", note),
          },
          tx,
        );
        await emit({
          type: "report.submitted",
          reportId: id,
          chapterId: report.chapterId,
          actorUserId: report.reporterUserId,
        });
        return { id };
      }),
    { unique: "alreadyReported" },
  );
}

export async function getReport(id: string, reach: ReviewReach) {
  const row = await findReport(id, reach);
  return row ? toDetail(row) : null;
}

/** Who a report is about, who answers for it, and who may not review it. */
export async function getReportRouting(id: string) {
  const row = await findReportRouting(id);
  if (!row) return null;

  const { reportedPassenger, ...report } = row;
  return {
    ...report,
    answerableUserId: report.managerUserId ?? report.reportedUserId,
    involvedUserIds: [
      report.reporterUserId,
      report.reportedUserId,
      report.managerUserId,
      reportedPassenger?.managedByUserId ?? null,
    ],
  };
}

export async function getDecisionNote(id: string) {
  const row = await findDecisionNote(id);
  return row ? unseal(keyOf(row), "decisionNote", row.decisionNote) : null;
}

export const listReports = (
  reach: ReviewReach,
  filter: ReportFilter,
): Promise<ReportSummary[]> =>
  findReports(reach, { ...filter, take: LIST_MAX });

/** How many reports wait for this reviewer, for the number in the sidebar. */
export const countOpenReports = (
  reach: ReviewReach,
  chapterIds: string[] | null,
) => countReports(reach, { open: true, chapterIds });

/**
 * Removing a message settles every open report about it, and the person who
 * wrote it hears about that once. By the time a removal is recorded the content
 * is gone, so it also overrules a "kept" that another admin saved meanwhile.
 */
export async function decide(
  id: string,
  {
    outcome,
    note,
    actorUserId,
  }: { outcome: ReportOutcome; note: string | null; actorUserId: string },
  now = new Date(),
) {
  const removed = outcome === "removed";
  await transaction(async (tx, emit) => {
    const report = await findReportForDecision(id, tx);
    if (!report) throw new DomainError("unknownReport");

    const decision = {
      status: outcome,
      decidedByUserId: actorUserId,
      decidedAt: now,
    };
    const { count } = await closeReport(
      id,
      removed ? ["open", "kept"] : ["open"],
      { ...decision, decisionNote: seal(keyOf(report), "decisionNote", note) },
      tx,
    );
    if (count !== 1) throw new DomainError("alreadyDecided");
    await emit({
      type: "report.decided",
      reportId: id,
      outcome,
      chapterId: report.chapterId,
      actorUserId,
      tellReporter: report.status === "open",
      tellReported: removed,
    });

    if (!removed || !report.messageId) return;
    for (const other of await findOpenReportsOfMessage(report.messageId, tx)) {
      const closed = await closeReport(other.id, ["open"], decision, tx);
      if (closed.count === 0) continue;
      await emit({
        type: "report.decided",
        reportId: other.id,
        outcome,
        chapterId: other.chapterId,
        actorUserId,
        tellReporter: true,
        tellReported: false,
      });
    }
  });
}

export const pruneDecidedReports = async (now = new Date()) =>
  (
    await deleteReportsDecidedBefore(
      new Date(now.getTime() - DECIDED_REPORT_RETENTION_DAYS * DAY_MS),
    )
  ).count;
