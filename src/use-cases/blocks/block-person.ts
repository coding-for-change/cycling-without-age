import { blocks } from "@/features/blocks";
import { DomainError } from "@/lib/domain-error";
import { knowsPerson } from "@/use-cases/knows-person";
import { resolvePerson, type Viewer } from "@/use-cases/person-access";

/** Someone out of sight reads as missing, so blocking never confirms an account. */
export async function blockPerson(viewer: Viewer, userId: string) {
  if (userId === viewer.user.id) throw new DomainError("self");

  const target = await resolvePerson({ kind: "user", id: userId });
  if (!target || !(await knowsPerson(viewer, target)))
    throw new DomainError("unknownPerson");

  await blocks.block(viewer.user.id, userId);
}
