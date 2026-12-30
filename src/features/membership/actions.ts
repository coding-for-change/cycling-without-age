"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { MAX_PILOT_CHAPTERS, membership } from "@/features/membership";
import type { FoundPerson } from "@/components/people-search";
import { requireAuth, requireChapterAdmin } from "@/lib/auth-guards";
import { avatarSeed, avatarSvg } from "@/lib/avatar";
import { invalidateAccess } from "@/lib/cache-tags";
import { actionFailure } from "@/lib/domain-error";
import { withinRateLimit } from "@/lib/rate-limit";

export type MembershipActionResult =
  | { ok: true }
  | { ok: false; error: "unknownChapter" | "alreadyPilot" | "generic" };

const chapterId = z.string().min(1).max(64);
const chapterIds = z.array(chapterId).min(1).max(MAX_PILOT_CHAPTERS);

export async function joinChapterAsPassenger(
  id: string,
): Promise<MembershipActionResult> {
  const session = await requireAuth();
  const parsed = chapterId.safeParse(id);
  if (!parsed.success) return { ok: false, error: "unknownChapter" };

  try {
    await membership.joinAsPassenger(session.user.id, parsed.data);
    revalidatePath("/onboarding");
    invalidateAccess({ userIds: [session.user.id] });
    return { ok: true };
  } catch (error) {
    return actionFailure(error, {
      unknownChapter: "unknownChapter",
    } as const);
  }
}

export async function applyToChaptersAsPilot(
  ids: string[],
): Promise<MembershipActionResult> {
  const session = await requireAuth();
  const parsed = chapterIds.safeParse([...new Set(ids)]);
  if (!parsed.success) return { ok: false, error: "generic" };

  try {
    await membership.submitPilotApplications({
      userId: session.user.id,
      chapterIds: parsed.data,
    });
    revalidatePath("/onboarding");
    return { ok: true };
  } catch (error) {
    return actionFailure(error, {
      unknownChapter: "unknownChapter",
      alreadyPilot: "alreadyPilot",
    } as const);
  }
}

export async function acknowledgeApproval(): Promise<MembershipActionResult> {
  const session = await requireAuth();

  try {
    await membership.markApprovalsSeen(session.user.id);
    return { ok: true };
  } catch (error) {
    return actionFailure(error, {});
  }
}

const successorSearch = z.object({
  chapterId,
  query: z.string().trim().min(1).max(191),
});

const SUCCESSORS_SHOWN = 6;

export type SuccessorSearchResult =
  | { ok: true; people: FoundPerson[] }
  | { ok: false; error: "rateLimited" | "generic" };

/** The contact is only shown where two people found share a name. */
export async function searchSuccessorsAction(
  input: unknown,
): Promise<SuccessorSearchResult> {
  const parsed = successorSearch.safeParse(input);
  if (!parsed.success) return { ok: true, people: [] };
  const session = await requireChapterAdmin(parsed.data.chapterId);

  const allowed = withinRateLimit(`successor-search:${session.user.id}`, {
    max: 60,
    windowMs: 60_000,
  });
  if (!allowed) return { ok: false, error: "rateLimited" };

  try {
    const found = await membership.searchMembersByName(
      [parsed.data.chapterId],
      parsed.data.query,
      { limit: SUCCESSORS_SHOWN, excludeUserId: session.user.id },
    );
    const sharesName = ({ name }: { name: string }) =>
      found.filter((other) => other.name === name).length > 1;
    return {
      ok: true,
      people: found.map((person) => ({
        userId: person.userId,
        name: person.name,
        avatarSvg: avatarSvg(avatarSeed(person.email)),
        subtitle: sharesName(person) ? person.contact : null,
      })),
    };
  } catch (error) {
    return actionFailure(error, {});
  }
}
