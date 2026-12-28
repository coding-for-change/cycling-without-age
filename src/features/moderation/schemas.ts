import { z } from "zod";
import { subjectRef } from "@/features/person-profiles/schemas";

const id = z.string().min(1).max(64);

export const REPORT_REASONS = [
  "spam",
  "harassment",
  "inappropriate",
  "safety",
  "other",
] as const;
export const reportReason = z.enum(REPORT_REASONS);
export type ReportReason = z.infer<typeof reportReason>;

export type ReportKind = "message" | "person";
export type ReportStatus = "open" | "kept" | "removed";

export const REPORT_NOTE_MAX = 1000;
const note = z
  .string()
  .trim()
  .max(REPORT_NOTE_MAX)
  .transform((value) => value || null)
  .nullable();

export const reportTarget = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("message"), messageId: id }),
  z.object({ kind: z.literal("person"), subject: subjectRef }),
]);
export type ReportTarget = z.infer<typeof reportTarget>;

export const reportInput = z.object({
  target: reportTarget,
  reason: reportReason,
  note,
});
export type ReportInput = z.infer<typeof reportInput>;

export const REPORT_OUTCOMES = ["kept", "removed"] as const;
export type ReportOutcome = (typeof REPORT_OUTCOMES)[number];

export const reviewInput = z.object({
  reportId: id,
  outcome: z.enum(REPORT_OUTCOMES),
  note,
});
export type ReviewInput = z.infer<typeof reviewInput>;

export const suspendInput = z.object({ userId: id, note });
export const reinstateInput = z.object({ userId: id });

export const reportId = id;
