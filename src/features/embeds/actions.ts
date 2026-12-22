"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { requireCatalogueOwner } from "@/lib/auth-guards";
import { invalidateEmbed } from "@/lib/cache-tags";
import { actionFailure } from "@/lib/domain-error";
import * as embeds from "./facade";
import { embedId, embedInput, embedPatch } from "./schemas";

export type EmbedActionResult =
  { ok: true } | { ok: false; error: "unknownEmbed" | "generic" };

export type EmbedCreated =
  { ok: true; id: string } | { ok: false; error: "generic" };

const refresh = () => revalidatePath("/admin/embeds", "layout");

const failed = (error: unknown) =>
  actionFailure(error, { unknownEmbed: "unknownEmbed" });

export async function createEmbedAction(
  input: z.input<typeof embedInput>,
): Promise<EmbedCreated> {
  const parsed = embedInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic" };
  const session = await requireCatalogueOwner(parsed.data);

  try {
    const embed = await embeds.createEmbed(parsed.data, session.user.id);
    refresh();
    return { ok: true, id: embed.id };
  } catch (error) {
    return actionFailure(error, {});
  }
}

export async function updateEmbedAction(
  id: string,
  input: z.input<typeof embedPatch>,
): Promise<EmbedActionResult> {
  const parsedId = embedId.safeParse(id);
  const parsed = embedPatch.safeParse(input);
  if (!parsedId.success || !parsed.success)
    return { ok: false, error: "generic" };
  const owner = await embeds.getEmbedOwner(parsedId.data);
  if (!owner) return { ok: false, error: "unknownEmbed" };
  const session = await requireCatalogueOwner(owner);

  try {
    await embeds.updateEmbed(parsedId.data, parsed.data, session.user.id);
    invalidateEmbed(parsedId.data);
    refresh();
    return { ok: true };
  } catch (error) {
    return failed(error);
  }
}

export async function deleteEmbedAction(
  id: string,
): Promise<EmbedActionResult> {
  const parsedId = embedId.safeParse(id);
  if (!parsedId.success) return { ok: false, error: "generic" };
  const owner = await embeds.getEmbedOwner(parsedId.data);
  if (!owner) return { ok: false, error: "unknownEmbed" };
  const session = await requireCatalogueOwner(owner);

  try {
    await embeds.deleteEmbed(parsedId.data, session.user.id);
    invalidateEmbed(parsedId.data);
    refresh();
    return { ok: true };
  } catch (error) {
    return failed(error);
  }
}
