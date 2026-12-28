"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth-guards";
import { createAttempt, type ActionResult } from "@/lib/domain-error";
import { withinRateLimit } from "@/lib/rate-limit";
import { blockPerson } from "@/use-cases/blocks/block-person";
import { blocks } from "./index";

const BLOCK_ERRORS = ["self", "unknownPerson"] as const;
const BLOCK_LIMIT = { max: 30, windowMs: 60 * 60_000 };

const personInput = z.object({ userId: z.string().min(1).max(64) });

const { attempt } = createAttempt(BLOCK_ERRORS, () =>
  revalidatePath("/", "layout"),
);

export type BlockResult = ActionResult<
  (typeof BLOCK_ERRORS)[number] | "generic"
>;

export async function blockPersonAction(input: unknown): Promise<BlockResult> {
  const session = await requireAuth();
  const parsed = personInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic" };
  if (!withinRateLimit(`block:${session.user.id}`, BLOCK_LIMIT))
    return { ok: false, error: "generic" };

  return attempt(() => blockPerson(session, parsed.data.userId));
}

export async function unblockPersonAction(
  input: unknown,
): Promise<BlockResult> {
  const session = await requireAuth();
  const parsed = personInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic" };

  return attempt(() => blocks.unblock(session.user.id, parsed.data.userId));
}
