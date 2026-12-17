import { membership } from "@/features/membership";
import { passengers } from "@/features/passengers";
import { DomainError } from "@/lib/domain-error";

export async function changeMemberRole(input: {
  userId: string;
  chapterId: string;
  actorUserId: string;
  change: membership.MemberRoleChange;
}) {
  if (input.change !== "promote") {
    const managed = await passengers.listPassengersManagedBy(input.userId);
    if (
      passengers
        .othersOf(managed)
        .some((rider) => rider.chapterId === input.chapterId)
    )
      throw new DomainError("managesRiders");
  }
  return membership.changeMemberRole(input);
}
