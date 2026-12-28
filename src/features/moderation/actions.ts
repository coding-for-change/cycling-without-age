"use server";

import { revalidatePath } from "next/cache";
import { requireAdminScope, requireAuth } from "@/lib/auth-guards";
import { invalidateAccess } from "@/lib/cache-tags";
import { createAttempt, type ActionResult } from "@/lib/domain-error";
import { withinRateLimit } from "@/lib/rate-limit";
import { reportContent } from "@/use-cases/moderation/report-content";
import { reviewReport } from "@/use-cases/moderation/review-report";
import {
  reinstateAccount,
  suspendAccount,
} from "@/use-cases/moderation/suspend-account";
import { reviewReachOf } from "./reach";
import {
  reinstateInput,
  reportInput,
  reviewInput,
  suspendInput,
} from "./schemas";

const REPORT_ERRORS = [
  "alreadyReported",
  "self",
  "unknownMessage",
  "unknownPerson",
] as const;

const REVIEW_ERRORS = [
  "alreadyDecided",
  "contentGone",
  "unknownReport",
] as const;

const INVALID = { ok: false, error: "generic" } as const;
const REPORT_LIMIT = { max: 10, windowMs: 60 * 60_000 };

const { attempt: attemptReport } = createAttempt(REPORT_ERRORS, () =>
  revalidatePath("/admin/moderation", "layout"),
);

const { attempt: attemptReview } = createAttempt(REVIEW_ERRORS, () => {
  revalidatePath("/admin", "layout");
  revalidatePath("/pilot", "layout");
  revalidatePath("/passenger", "layout");
});

export async function reportContentAction(
  input: unknown,
): Promise<
  ActionResult<(typeof REPORT_ERRORS)[number] | "rateLimited" | "generic">
> {
  const session = await requireAuth();
  const parsed = reportInput.safeParse(input);
  if (!parsed.success) return INVALID;
  if (!withinRateLimit(`report-content:${session.user.id}`, REPORT_LIMIT))
    return { ok: false, error: "rateLimited" };

  return attemptReport(async () => {
    await reportContent(session, parsed.data);
  });
}

/** The reach travels into the query, so a report out of reach reads as missing. */
export async function reviewReportAction(
  input: unknown,
): Promise<ActionResult<(typeof REVIEW_ERRORS)[number] | "generic">> {
  const { session, scope } = await requireAdminScope();
  const parsed = reviewInput.safeParse(input);
  if (!parsed.success) return INVALID;

  return attemptReview(() =>
    reviewReport(reviewReachOf(session.user.id, scope), parsed.data),
  );
}

const { attempt: attemptSuspension } = createAttempt(["unknownPerson"], () =>
  revalidatePath("/admin", "layout"),
);

export type SuspensionResult = ActionResult<"unknownPerson" | "generic">;

export async function suspendAccountAction(
  input: unknown,
): Promise<SuspensionResult> {
  const { session, scope } = await requireAdminScope();
  const parsed = suspendInput.safeParse(input);
  if (!parsed.success) return INVALID;

  return attemptSuspension(async () => {
    await suspendAccount({ userId: session.user.id, scope }, parsed.data);
    invalidateAccess({ userIds: [parsed.data.userId] });
  });
}

export async function reinstateAccountAction(
  input: unknown,
): Promise<SuspensionResult> {
  const { session, scope } = await requireAdminScope();
  const parsed = reinstateInput.safeParse(input);
  if (!parsed.success) return INVALID;

  const { userId } = parsed.data;
  return attemptSuspension(async () => {
    await reinstateAccount({ userId: session.user.id, scope }, userId);
    invalidateAccess({ userIds: [userId] });
  });
}
