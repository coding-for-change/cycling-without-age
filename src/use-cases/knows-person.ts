import { chat } from "@/features/chat";
import {
  relationTo,
  type PersonTarget,
  type Viewer,
} from "@/use-cases/person-access";

/**
 * Whether someone may report or block a person: they can see their profile, or
 * they are in a chat together. Riders in one ride chat have only the latter.
 */
export async function knowsPerson(viewer: Viewer, target: PersonTarget) {
  if ((await relationTo(viewer, target)) !== null) return true;
  return (
    target.subject.kind === "user" &&
    (await chat.shareConversation(viewer.user.id, target.subject.id))
  );
}
