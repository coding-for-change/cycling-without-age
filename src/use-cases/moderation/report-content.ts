import { admins } from "@/features/admins";
import { chapters } from "@/features/chapters";
import { chat } from "@/features/chat";
import { membership } from "@/features/membership";
import { moderation, type ReportInput } from "@/features/moderation";
import type { SubjectRef } from "@/features/person-profiles";
import { DomainError } from "@/lib/domain-error";
import {
  canEdit,
  relationTo,
  resolvePerson,
  type PersonTarget,
  type Viewer,
} from "@/use-cases/person-access";

async function reportedMessage(viewer: Viewer, messageId: string) {
  const message = await chat.getMessage(messageId);
  const conversation = message
    ? await chat.getConversation(message.conversationId, viewer.user.id)
    : null;
  if (!message || !conversation) throw new DomainError("unknownMessage");
  if (message.kind !== "text" || message.deletedAt !== null)
    throw new DomainError("unknownMessage");
  const { senderId } = message;
  if (senderId === viewer.user.id) throw new DomainError("self");
  const sender = senderId
    ? await resolvePerson({ kind: "user", id: senderId })
    : null;

  return {
    kind: "message" as const,
    reportedUserId: senderId,
    reportedPassengerId: null,
    managerUserId: null,
    chapterId: conversation.chapterId ?? sharedChapterOf(viewer, sender),
    message: {
      id: message.id,
      text: message.text,
      sentAt: new Date(message.createdAt),
    },
  };
}

async function reportedPerson(viewer: Viewer, ref: SubjectRef) {
  const target = await resolvePerson(ref);
  if (!target) throw new DomainError("unknownPerson");

  const { subject } = target;
  const relation = await relationTo(viewer, target);
  if (canEdit(relation)) throw new DomainError("self");
  const knowsThem =
    relation !== null ||
    (subject.kind === "user" &&
      (await chat.haveDirectChat(viewer.user.id, subject.id)));
  if (!knowsThem) throw new DomainError("unknownPerson");

  return {
    kind: "person" as const,
    reportedUserId: subject.kind === "user" ? subject.id : null,
    reportedPassengerId: subject.kind === "passenger" ? subject.id : null,
    managerUserId: target.managedAccount ? target.managedByUserId : null,
    chapterId: sharedChapterOf(viewer, target),
    message: null,
  };
}

/** The chapter both are in, else the reported person's, else the reporter's. */
function sharedChapterOf(viewer: Viewer, target: PersonTarget | null) {
  const own = viewer.access.memberships.map((m) => m.chapterId);
  const theirs = target?.chapterIds ?? [];
  return own.find((id) => theirs.includes(id)) ?? theirs[0] ?? own[0] ?? null;
}

async function runsSomething(userId: string) {
  const [memberships, countryIds, superadmin] = await Promise.all([
    membership.listMembershipsOfUser(userId),
    chapters.listCountriesAdministeredBy(userId),
    admins.isSuperadmin(userId),
  ]);
  return (
    superadmin ||
    countryIds.length > 0 ||
    memberships.some((m) => m.roles.includes("admin"))
  );
}

/**
 * Only someone who can see the content may report it; anything else reads as
 * missing, so a report never confirms that a message or an account exists.
 */
export async function reportContent(
  viewer: Viewer,
  { target, reason, note }: ReportInput,
) {
  const reported =
    target.kind === "message"
      ? await reportedMessage(viewer, target.messageId)
      : await reportedPerson(viewer, target.subject);

  const answerableUserId = reported.managerUserId ?? reported.reportedUserId;

  return moderation.submit({
    ...reported,
    reason,
    note,
    reporterUserId: viewer.user.id,
    aboutAdmin:
      answerableUserId !== null && (await runsSomething(answerableUserId)),
  });
}
